import { Test, TestingModule } from '@nestjs/testing';
import { AuthService } from './auth.service.js';
import { AuthController } from './auth.controller.js';
import { TurnstileService } from './turnstile.service.js';

describe('AuthController', () => {
  let controller: AuthController;
  const authService = {
    register: vi.fn(),
    login: vi.fn(),
    getProfile: vi.fn(),
    updateProfile: vi.fn(),
  };
  const turnstileService = {
    verify: vi.fn(),
  };

  beforeEach(async () => {
    vi.clearAllMocks();
    const module: TestingModule = await Test.createTestingModule({
      controllers: [AuthController],
      providers: [
        { provide: AuthService, useValue: authService },
        { provide: TurnstileService, useValue: turnstileService },
      ],
    }).compile();

    controller = module.get<AuthController>(AuthController);
  });

  it('should be defined', () => {
    expect(controller).toBeDefined();
  });

  it('verifies CAPTCHA and forwards username with registration details', async () => {
    const body = {
      email: 'person@example.com',
      name: 'Feria',
      username: 'feria_user',
      password: 'StrongPass1!',
      turnstileToken: 'captcha-token',
    };
    authService.register.mockResolvedValue({ email: body.email });

    await controller.register(body);

    expect(turnstileService.verify).toHaveBeenCalledWith(
      body.turnstileToken,
      'register',
    );
    expect(authService.register).toHaveBeenCalledWith(
      body.email,
      body.name,
      body.password,
      body.username,
    );
  });

  it('validates a login CAPTCHA before checking credentials', async () => {
    const body = {
      identifier: 'person@example.com',
      password: 'StrongPass1!',
      turnstileToken: 'login-captcha',
    };
    const request = {
      ip: '192.0.2.1',
      get: vi.fn().mockReturnValue('FeriaPOS test'),
    };
    authService.login.mockResolvedValue({ accessToken: 'jwt' });

    await controller.login(body, request as never);

    expect(turnstileService.verify).toHaveBeenCalledWith(
      body.turnstileToken,
      'login',
    );
    expect(authService.login).toHaveBeenCalledWith(
      body.identifier,
      body.password,
      request.ip,
      'FeriaPOS test',
    );
  });

  it('uses the authenticated user id for profile reads and updates', async () => {
    const user = {
      id: 17,
      email: 'person@example.com',
      name: 'Owner',
    };
    const changes = {
      username: 'owner_17',
      businessName: 'Owner Studio',
    };
    authService.getProfile.mockResolvedValue({ ...user, ...changes });
    authService.updateProfile.mockResolvedValue({
      ...user,
      ...changes,
    });

    await controller.getProfile(user);
    await controller.updateProfile(changes, user);

    expect(authService.getProfile).toHaveBeenCalledWith(user.id);
    expect(authService.updateProfile).toHaveBeenCalledWith(
      user.id,
      changes,
    );
  });
});
