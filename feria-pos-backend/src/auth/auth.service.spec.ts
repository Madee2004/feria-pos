import { Test, TestingModule } from '@nestjs/testing';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcrypt';
import { UsersService } from '../users/users.service.js';
import { AuthService } from './auth.service.js';
import { EmailActivationService } from './email-activation.service.js';
import { AccessLogService } from './access-log.service.js';

vi.mock('bcrypt', () => ({
  compare: vi.fn(),
  hash: vi.fn(),
}));

describe('AuthService', () => {
  let service: AuthService;
  const usersService = {
    findByEmail: vi.fn(),
    findByUsername: vi.fn(),
    create: vi.fn(),
    findById: vi.fn(),
    findByIdentifier: vi.fn(),
    registerFailedLogin: vi.fn(),
    resetFailedLogin: vi.fn(),
    updateProfile: vi.fn(),
  };
  const emailActivationService = {
    requestCode: vi.fn(),
  };
  const jwtService = { sign: vi.fn(() => 'signed-jwt') };
  const accessLogService = { record: vi.fn() };

  beforeEach(async () => {
    vi.clearAllMocks();
    vi.mocked(bcrypt.compare).mockReset();
    vi.mocked(bcrypt.hash)
      .mockReset()
      .mockResolvedValue('password-hash');
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AuthService,
        { provide: UsersService, useValue: usersService },
        { provide: JwtService, useValue: jwtService },
        {
          provide: EmailActivationService,
          useValue: emailActivationService,
        },
        { provide: AccessLogService, useValue: accessLogService },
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

  it('uses the same credential error for unknown identifiers', async () => {
    vi.mocked(bcrypt.compare).mockResolvedValue(false);
    usersService.findByIdentifier.mockResolvedValue(null);

    await expect(
      service.login('missing@example.com', 'wrong', null, null),
    ).rejects.toThrow('Credenciales incorrectas.');

    expect(usersService.registerFailedLogin).not.toHaveBeenCalled();
    expect(accessLogService.record).toHaveBeenCalledWith(
      'LOGIN_FAILED',
      'missing@example.com',
      null,
      null,
      null,
    );
  });

  it('locks after the third failed password attempt without exposing account state', async () => {
    const user = {
      id: 21,
      email: 'person@example.com',
      username: 'person',
      passwordHash: 'stored-hash',
      emailVerifiedAt: new Date(),
      tokenVersion: 0,
    };
    const lockedUntil = new Date(Date.now() + 15 * 60_000);
    let attempts = 0;
    vi.mocked(bcrypt.compare).mockResolvedValue(false);
    usersService.findByIdentifier.mockResolvedValue(user);
    usersService.registerFailedLogin.mockImplementation(async () => {
      attempts++;
      return {
        ...user,
        failedLoginAttempts: attempts,
        lockedUntil: attempts >= 3 ? lockedUntil : null,
      };
    });

    const messages: string[] = [];
    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        await service.login(
          user.email,
          'wrong',
          '192.0.2.1',
          'test browser',
        );
      } catch (error) {
        messages.push((error as Error).message);
      }
    }

    expect(attempts).toBe(3);
    expect(messages).toEqual([
      'Credenciales incorrectas.',
      'Credenciales incorrectas.',
      'Credenciales incorrectas.',
    ]);
    expect(accessLogService.record).toHaveBeenCalledWith(
      'LOGIN_BLOCKED',
      user.email,
      user.id,
      '192.0.2.1',
      'test browser',
    );
  });

  it('rejects an already locked account with the generic credential response', async () => {
    const user = {
      id: 22,
      email: 'person@example.com',
      passwordHash: 'stored-hash',
      lockedUntil: new Date(Date.now() + 15 * 60_000),
    };
    vi.mocked(bcrypt.compare).mockResolvedValue(false);
    usersService.findByIdentifier.mockResolvedValue(user);

    await expect(
      service.login(user.email, 'wrong', null, null),
    ).rejects.toThrow('Credenciales incorrectas.');
    expect(usersService.registerFailedLogin).not.toHaveBeenCalled();
  });

  it('allows correct credentials after lock expiry and resets the counter', async () => {
    const user = {
      id: 23,
      email: 'person@example.com',
      name: 'Person',
      username: 'person',
      businessName: 'Person Studio',
      passwordHash: 'stored-hash',
      emailVerifiedAt: new Date(),
      tokenVersion: 0,
      failedLoginAttempts: 3,
      lockedUntil: new Date(Date.now() - 1),
    };
    vi.mocked(bcrypt.compare).mockResolvedValue(true);
    usersService.findByIdentifier.mockResolvedValue(user);

    const result = await service.login(
      user.email,
      'correct',
      null,
      null,
    );

    expect(result.accessToken).toBe('signed-jwt');
    expect(usersService.resetFailedLogin).toHaveBeenCalledWith(user.id);
    expect(jwtService.sign).toHaveBeenCalledWith(
      expect.objectContaining({ sub: user.id }),
    );
  });
});
