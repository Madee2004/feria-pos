import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { User } from './user.entity.js';
import { UsersService } from './users.service.js';

describe('UsersService', () => {
  let service: UsersService;
  let userRepository: Pick<
    Repository<User>,
    'findOne' | 'create' | 'save' | 'query'
  >;

  beforeEach(async () => {
    userRepository = {
      findOne: vi.fn(),
      create: vi.fn((userData: Partial<User>) => userData as User),
      save: vi.fn(),
      query: vi.fn(),
    } as unknown as Pick<
      Repository<User>,
      'findOne' | 'create' | 'save' | 'query'
    >;

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        UsersService,
        { provide: getRepositoryToken(User), useValue: userRepository },
      ],
    }).compile();

    service = module.get<UsersService>(UsersService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  it('looks up email addresses in lowercase', async () => {
    await service.findByEmail('SELLER@example.com');

    expect(userRepository.findOne).toHaveBeenCalledWith({
      where: { email: 'seller@example.com' },
    });
  });

  it('creates users with lowercase email addresses', async () => {
    const user = { email: 'SELLER@example.com', name: 'Seller' };
    vi.mocked(userRepository.save).mockResolvedValue(user as User);

    await service.create(user);

    expect(userRepository.create).toHaveBeenCalledWith({
      ...user,
      email: 'seller@example.com',
    });
    expect(userRepository.save).toHaveBeenCalled();
  });

  it('returns a clear conflict for duplicate registration identifiers', async () => {
    vi.mocked(userRepository.save).mockRejectedValue({
      driverError: { code: '23505' },
    } as never);

    await expect(
      service.create({
        email: 'seller@example.com',
        username: 'seller',
      }),
    ).rejects.toThrow(
      'El correo electrónico o nombre de usuario ya está registrado.',
    );
  });

  it('normalizes username and changes only the profile fields', async () => {
    const user = {
      id: 4,
      email: 'seller@example.com',
      name: 'Account name',
      username: 'old_name',
      businessName: 'Old business',
    } as User;
    vi.mocked(userRepository.findOne).mockResolvedValue(user);
    vi.mocked(userRepository.query).mockResolvedValue([]);
    vi.mocked(userRepository.save).mockImplementation(
      async (value) => value,
    );

    const result = await service.updateProfile(4, {
      username: 'New_Name',
      businessName: 'New business',
    });

    expect(result.username).toBe('new_name');
    expect(result.businessName).toBe('New business');
    expect(result.name).toBe('Account name');
    expect(userRepository.query).toHaveBeenCalledWith(
      expect.stringContaining('LOWER("username")'),
      ['new_name', 4],
    );
  });

  it('rejects a username already owned by another user', async () => {
    vi.mocked(userRepository.findOne).mockResolvedValue({
      id: 4,
      email: 'seller@example.com',
      name: 'Account name',
      username: 'old_name',
      businessName: 'Old business',
    } as User);
    vi.mocked(userRepository.query).mockResolvedValue([{ id: 9 }]);

    await expect(
      service.updateProfile(4, { username: 'other_name' }),
    ).rejects.toThrow('Este nombre de usuario ya está registrado.');
    expect(userRepository.save).not.toHaveBeenCalled();
  });

  it('translates a concurrent username collision to a conflict', async () => {
    vi.mocked(userRepository.findOne).mockResolvedValue({
      id: 4,
      email: 'seller@example.com',
      name: 'Account name',
      username: 'old_name',
      businessName: 'Old business',
    } as User);
    vi.mocked(userRepository.query).mockResolvedValue([]);
    vi.mocked(userRepository.save).mockRejectedValue({
      driverError: { code: '23505' },
    } as never);

    await expect(
      service.updateProfile(4, { username: 'other_name' }),
    ).rejects.toThrow('Este nombre de usuario ya está registrado.');
  });

  it('rejects an empty profile update', async () => {
    await expect(service.updateProfile(4, {})).rejects.toThrow(
      'Debes indicar un nombre de usuario o de emprendimiento.',
    );
    expect(userRepository.findOne).not.toHaveBeenCalled();
  });

  it('increments attempts atomically and applies the three-failure 15-minute lock', async () => {
    vi.mocked(userRepository.query).mockResolvedValue([]);
    vi.mocked(userRepository.findOne).mockResolvedValue(null);

    await service.registerFailedLogin(17);

    const [query, parameters] = vi.mocked(
      userRepository.query,
    ).mock.calls[0];
    expect(query).toContain('"failedLoginAttempts" + 1');
    expect(query).toContain('>= 3');
    expect(query).toContain("INTERVAL '15 minutes'");
    expect(query).toContain('"lockedUntil" <= NOW()');
    expect(parameters).toEqual([17]);
  });
});
