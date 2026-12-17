
import {
  BadRequestException,
  Injectable,
  NotFoundException,
  ConflictException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';

import { Product } from './product.entity.js';
import { CreateProductDto } from './dto/create-product.dto.js';
import { UpdateProductDto } from './dto/update-product.dto.js';

@Injectable()
export class ProductsService {
  constructor(
    @InjectRepository(Product)
    private readonly productsRepository: Repository<Product>,
  ) { }


  async create(
    userId: number,
    dto: CreateProductDto,
  ): Promise<Product> {
    const sku = dto.sku.trim();
    if (!sku) {
      throw new BadRequestException('El SKU es obligatorio.');
    }
    const syncId = dto.syncId ?? null;

    const existingSync = syncId
      ? await this.productsRepository.findOne({
        where: { userId, syncId },
        withDeleted: true,
      })
      : null;

    if (existingSync) {
      if (existingSync.deletedAt) {
        throw new ConflictException(
          'Este producto ya fue eliminado.',
        );
      }

      if (
        existingSync.sku !== sku ||
        existingSync.name !== dto.name.trim() ||
        existingSync.category !== dto.category.trim()
      ) {
        throw new ConflictException(
          'El syncId ya pertenece a otro producto.',
        );
      }

      return existingSync;
    }

    const existingSku = await this.productsRepository.findOne({
      where: { userId, sku },
      withDeleted: true,
    });

    if (existingSku) {
      throw new ConflictException(
        `El SKU ${sku} ya está registrado.`,
      );
    }

    const product = this.productsRepository.create({
      ...dto,
      userId,
      sku,
      syncId,
      name: dto.name.trim(),
      category: dto.category.trim(),
      imageUrl: dto.imageUrl || null,
      attributes: dto.attributes ?? [],
      productionOrigin: dto.productionOrigin ?? null,
    });

    try {
      return await this.productsRepository.save(product);
    } catch (error) {
      if (this.isUniqueViolation(error)) {
        if (syncId) {
          const saved = await this.productsRepository.findOne({
            where: { userId, syncId },
            withDeleted: true,
          });

          if (saved) {
            if (saved.deletedAt) {
              throw new ConflictException(
                'Este producto ya fue eliminado.',
              );
            }

            if (
              saved.sku === sku &&
              saved.name === dto.name.trim() &&
              saved.category === dto.category.trim()
            ) {
              return saved;
            }
          }
        }

        throw new ConflictException(
          'El SKU o syncId ya está registrado.',
        );
      }

      throw error;
    }
  }


  async findAll(userId: number): Promise<Product[]> {
    return this.productsRepository.find({
      where: { userId },
      order: { id: 'DESC' },
    });
  }

  async findAllForSync(userId: number): Promise<Product[]> {
    return this.productsRepository.find({
      where: { userId },
      withDeleted: true,
      order: { id: 'DESC' },
    });
  }

  async findOne(
    userId: number,
    id: number,
  ): Promise<Product> {
    const product = await this.productsRepository.findOne({
      where: { id, userId },
    });

    if (!product) {
      throw new NotFoundException(
        `Producto ${id} no encontrado.`,
      );
    }

    return product;
  }

  async update(
    userId: number,
    id: number,
    dto: UpdateProductDto,
  ): Promise<Product> {
    await this.findOne(userId, id);
    const { expectedUpdatedAt, ...fields } = dto;

    if (!expectedUpdatedAt) {
      throw new ConflictException(
        'Sincroniza el producto antes de actualizarlo.',
      );
    }

    if (dto.sku !== undefined) {
      const sku = dto.sku.trim();
      const existing = await this.productsRepository.findOne({
        where: { userId, sku },
        withDeleted: true,
      });

      if (existing && existing.id !== id) {
        throw new ConflictException(
          `El SKU ${sku} ya está registrado.`,
        );
      }
    }

    const changes: Partial<Product> = {
      ...fields,
      ...(dto.sku !== undefined && {
        sku: dto.sku.trim(),
      }),
      ...(dto.name !== undefined && {
        name: dto.name.trim(),
      }),
      ...(dto.category !== undefined && {
        category: dto.category.trim(),
      }),
    };

    try {
      // La API serializa el token de versión a milisegundos.
      const updated = await this.productsRepository
        .createQueryBuilder()
        .update(Product)
        .set({ ...changes, updatedAt: new Date() })
        .where(
          '"id" = :id AND "userId" = :userId AND "deletedAt" IS NULL',
          { id, userId },
        )
        .andWhere(
          `date_trunc('milliseconds', "updatedAt") = :expectedUpdatedAt`,
          { expectedUpdatedAt: new Date(expectedUpdatedAt) },
        )
        .execute();

      if (updated.affected !== 1) {
        throw new ConflictException(
          'El producto cambió en otro dispositivo. Sincroniza antes de volver a guardar.',
        );
      }

      return this.findOne(userId, id);
    } catch (error) {
      if (this.isUniqueViolation(error)) {
        throw new ConflictException(
          'El SKU ya está registrado.',
        );
      }
      throw error;
    }
  }

  async remove(
    userId: number,
    id: number,
    expectedUpdatedAt?: string,
  ): Promise<{ message: string; product: Product }> {
    const product = await this.productsRepository.findOne({
      where: { id, userId },
      withDeleted: true,
    });

    if (!product) {
      throw new NotFoundException(`Producto ${id} no encontrado.`);
    }

    if (product.deletedAt) {
      return {
        message: `Producto ${id} ya estaba eliminado.`,
        product,
      };
    }

    if (!expectedUpdatedAt) {
      throw new ConflictException(
        'Sincroniza el producto antes de eliminarlo.',
      );
    }

    if (new Date(expectedUpdatedAt).getTime() !== product.updatedAt.getTime()) {
      throw new ConflictException(
        'El producto cambió en otro dispositivo. Sincroniza antes de eliminarlo.',
      );
    }

    const deletedAt = new Date();
    const deleted = await this.productsRepository
      .createQueryBuilder()
      .update(Product)
      .set({ deletedAt, updatedAt: deletedAt })
      .where(
        '"id" = :id AND "userId" = :userId AND "deletedAt" IS NULL',
        { id, userId },
      )
      .andWhere(
        `date_trunc('milliseconds', "updatedAt") = :expectedUpdatedAt`,
        { expectedUpdatedAt: new Date(expectedUpdatedAt) },
      )
      .execute();

    if (deleted.affected !== 1) {
      throw new ConflictException(
        'El producto cambió en otro dispositivo. Sincroniza antes de eliminarlo.',
      );
    }

    const tombstone = await this.productsRepository.findOne({
      where: { id, userId },
      withDeleted: true,
    });

    if (!tombstone?.deletedAt) {
      throw new NotFoundException(`Producto ${id} no encontrado.`);
    }

    return {
      message: `Producto ${id} eliminado lógicamente.`,
      product: tombstone,
    };
  }

  private isUniqueViolation(error: unknown): boolean {
    if (!error || typeof error !== 'object') {
      return false;
    }

    const driverError = (
      error as { driverError?: { code?: string } }
    ).driverError;

    return driverError?.code === '23505';
  }
}
