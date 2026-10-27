import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { User } from './user.entity.js';
import { UsersService } from './users.service.js';

describe('UsersService', () => {
  let service: UsersService;
  let userRepository: Pick<Repository<User>, 'findOne' | 'create' | 'save'>;

  beforeEach(async () => {
    userRepository = {
      findOne: vi.fn(),
      create: vi.fn((userData: Partial<User>) => userData as User),
      save: vi.fn(),
    } as unknown as Pick<Repository<User>, 'findOne' | 'create' | 'save'>;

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
});
