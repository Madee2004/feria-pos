import type { Repository, UpdateResult } from 'typeorm';
import { CreateProductDto } from './dto/create-product.dto.js';
import { Product } from './product.entity.js';
import { ProductsService } from './products.service.js';

describe('ProductsService logical deletion and sync', () => {
  let service: ProductsService;
  let repository: Pick<
    Repository<Product>,
    'find' | 'findOne' | 'createQueryBuilder'
  >;
  let queryBuilder: {
    update: ReturnType<typeof vi.fn>;
    set: ReturnType<typeof vi.fn>;
    where: ReturnType<typeof vi.fn>;
    andWhere: ReturnType<typeof vi.fn>;
    execute: ReturnType<typeof vi.fn>;
  };

  beforeEach(() => {
    queryBuilder = {
      update: vi.fn().mockReturnThis(),
      set: vi.fn().mockReturnThis(),
      where: vi.fn().mockReturnThis(),
      andWhere: vi.fn().mockReturnThis(),
      execute: vi.fn(),
    };
    repository = {
      find: vi.fn(),
      findOne: vi.fn(),
      createQueryBuilder: vi.fn(() => queryBuilder),
    } as unknown as Pick<
      Repository<Product>,
      'find' | 'findOne' | 'createQueryBuilder'
    >;
    service = new ProductsService(
      repository as Repository<Product>,
    );
  });

  it('returns tombstones only through the authenticated sync query', async () => {
    vi.mocked(repository.find).mockResolvedValue([]);

    await service.findAllForSync(17);

    expect(repository.find).toHaveBeenCalledWith({
      where: { userId: 17 },
      withDeleted: true,
      order: { id: 'DESC' },
    });
  });

  it('uses the active-only query for normal inventory reads', async () => {
    vi.mocked(repository.find).mockResolvedValue([]);

    await service.findAll(17);

    expect(repository.find).toHaveBeenCalledWith({
      where: { userId: 17 },
      order: { id: 'DESC' },
    });
  });

  it.each(['', '   '])(
    'does not normalize an empty SKU into a stored identifier',
    async sku => {
      await expect(
        service.create(
          17,
          Object.assign(new CreateProductDto(), { sku }),
        ),
      ).rejects.toThrow('El SKU es obligatorio.');

      expect(repository.findOne).not.toHaveBeenCalled();
    },
  );

  it('does not allow one user to delete another user product', async () => {
    vi.mocked(repository.findOne).mockResolvedValue(null);

    await expect(service.remove(17, 91)).rejects.toThrow(
      'Producto 91 no encontrado.',
    );

    expect(repository.findOne).toHaveBeenCalledWith({
      where: { id: 91, userId: 17 },
      withDeleted: true,
    });
    expect(repository.createQueryBuilder).not.toHaveBeenCalled();
  });

  it('soft-deletes the owned product and returns its tombstone', async () => {
    const updatedAt = new Date('2026-01-01T00:00:00.000Z');
    const active = {
      id: 91,
      userId: 17,
      updatedAt,
      deletedAt: null,
    } as Product;
    const tombstone = {
      ...active,
      deletedAt: new Date('2026-01-02T00:00:00.000Z'),
    };
    vi.mocked(repository.findOne)
      .mockResolvedValueOnce(active)
      .mockResolvedValueOnce(tombstone);
    queryBuilder.execute.mockResolvedValue({
      affected: 1,
    } as UpdateResult);

    const result = await service.remove(
      17,
      91,
      updatedAt.toISOString(),
    );

    expect(queryBuilder.update).toHaveBeenCalledWith(Product);
    expect(queryBuilder.set).toHaveBeenCalledWith(
      expect.objectContaining({
        deletedAt: expect.any(Date),
        updatedAt: expect.any(Date),
      }),
    );
    expect(queryBuilder.where).toHaveBeenCalledWith(
      '"id" = :id AND "userId" = :userId AND "deletedAt" IS NULL',
      { id: 91, userId: 17 },
    );
    expect(queryBuilder.andWhere).toHaveBeenCalledWith(
      expect.stringContaining('date_trunc'),
      { expectedUpdatedAt: updatedAt },
    );
    expect(result.product.deletedAt).toBeTruthy();
  });

  it('rejects deletion if the product changed after the client last saw it', async () => {
    vi.mocked(repository.findOne).mockResolvedValue({
      id: 91,
      userId: 17,
      updatedAt: new Date('2026-01-02T00:00:00.000Z'),
      deletedAt: null,
    } as Product);

    await expect(
      service.remove(
        17,
        91,
        '2026-01-01T00:00:00.000Z',
      ),
    ).rejects.toThrow(
      'El producto cambió en otro dispositivo. Sincroniza antes de eliminarlo.',
    );
    expect(repository.createQueryBuilder).not.toHaveBeenCalled();
  });

  it('rejects a stale edit instead of overwriting newer server data', async () => {
    vi.mocked(repository.findOne).mockResolvedValue({
      id: 91,
      userId: 17,
      sku: 'A-1',
      updatedAt: new Date('2026-01-02T00:00:00.000Z'),
      deletedAt: null,
    } as Product);
    queryBuilder.execute.mockResolvedValue({
      affected: 0,
    } as UpdateResult);

    await expect(
      service.update(17, 91, {
        name: 'Stale edit',
        expectedUpdatedAt: '2026-01-01T00:00:00.000Z',
      }),
    ).rejects.toThrow(
      'El producto cambió en otro dispositivo. Sincroniza antes de volver a guardar.',
    );
    expect(queryBuilder.set).toHaveBeenCalledWith(
      expect.objectContaining({ name: 'Stale edit' }),
    );
    expect(queryBuilder.andWhere).toHaveBeenCalledWith(
      expect.stringContaining('date_trunc'),
      {
        expectedUpdatedAt: new Date(
          '2026-01-01T00:00:00.000Z',
        ),
      },
    );
  });

  it('requires an observed server version before updating', async () => {
    vi.mocked(repository.findOne).mockResolvedValue({
      id: 91,
      userId: 17,
      updatedAt: new Date('2026-01-02T00:00:00.000Z'),
      deletedAt: null,
    } as Product);

    await expect(
      service.update(17, 91, { name: 'Unversioned edit' }),
    ).rejects.toThrow(
      'Sincroniza el producto antes de actualizarlo.',
    );
    expect(repository.createQueryBuilder).not.toHaveBeenCalled();
  });
});
