import { Test, TestingModule } from '@nestjs/testing';
import { JwtService } from '@nestjs/jwt';
import { UsersService } from '../users/users.service.js';
import { AuthService } from './auth.service.js';
import { EmailActivationService } from './email-activation.service.js';
import { AccessLogService } from './access-log.service.js';

describe('AuthService', () => {
  let service: AuthService;
  const usersService = {
    findByEmail: vi.fn(),
    findByUsername: vi.fn(),
    create: vi.fn(),
    findById: vi.fn(),
    updateProfile: vi.fn(),
  };
  const emailActivationService = {
    requestCode: vi.fn(),
  };

  beforeEach(async () => {
    vi.clearAllMocks();
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AuthService,
        { provide: UsersService, useValue: usersService },
        { provide: JwtService, useValue: {} },
        {
          provide: EmailActivationService,
          useValue: emailActivationService,
        },
        { provide: AccessLogService, useValue: { record: vi.fn() } },
      ],
    }).compile();

    service = module.get<AuthService>(AuthService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  it('initializes businessName from the registration name', async () => {
    usersService.findByEmail.mockResolvedValue(null);
    usersService.findByUsername.mockResolvedValue(null);
    usersService.create.mockImplementation(
      async (user: Record<string, unknown>) => ({
        ...user,
        id: 10,
        email: 'person@example.com',
      }),
    );

    await service.register(
      'person@example.com',
      '  My Studio  ',
      'StrongPass1!',
      'my_studio',
    );

    expect(usersService.create).toHaveBeenCalledWith(
      expect.objectContaining({
        name: 'My Studio',
        businessName: 'My Studio',
      }),
    );
    expect(emailActivationService.requestCode).toHaveBeenCalledWith(
      'person@example.com',
    );
  });

  it('returns the saved profile without exposing password data', async () => {
    usersService.findById.mockResolvedValue({
      id: 10,
      email: 'person@example.com',
      name: 'Account name',
      username: 'my_studio',
      businessName: 'My Studio',
      passwordHash: 'secret-hash',
    });

    await expect(service.getProfile(10)).resolves.toEqual({
      id: 10,
      email: 'person@example.com',
      name: 'Account name',
      username: 'my_studio',
      businessName: 'My Studio',
    });
  });

  it('updates profile fields for the requested account', async () => {
    const updatedUser = {
      id: 10,
      email: 'person@example.com',
      name: 'Account name',
      username: 'my_studio',
      businessName: 'My Studio',
    };
    usersService.updateProfile.mockResolvedValue(updatedUser);

    await expect(
      service.updateProfile(10, {
        username: 'my_studio',
        businessName: 'My Studio',
      }),
    ).resolves.toEqual(updatedUser);
    expect(usersService.updateProfile).toHaveBeenCalledWith(10, {
      username: 'my_studio',
      businessName: 'My Studio',
    });
  });
});
