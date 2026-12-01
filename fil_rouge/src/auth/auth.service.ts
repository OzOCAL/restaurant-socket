import {
  ConflictException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
  OnModuleInit,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { compare, hash } from 'bcryptjs';
import type {
  CreateUserType,
  LoginType,
  UpdateUserType,
} from '@fil-rouge/shared';
import { PrismaService } from '../prisma/prisma.service.js';
import { RealtimeService } from '../realtime/realtime.service.js';
import type { AuthenticatedUser } from './user.types.js';

@Injectable()
export class AuthService implements OnModuleInit {
  private readonly logger = new Logger(AuthService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly jwt: JwtService,
    private readonly realtime: RealtimeService,
  ) {}

  async onModuleInit(): Promise<void> {
    const username = process.env.BOOTSTRAP_MANAGER_USERNAME;
    const password = process.env.BOOTSTRAP_MANAGER_PASSWORD;

    if ((await this.prisma.user.count()) > 0) {
      return;
    }

    if (!username && !password) {
      this.logger.warn(
        'No users exist; set bootstrap manager credentials to create the initial account',
      );
      return;
    }
    if (!username || !password || password.length < 12) {
      throw new Error(
        'Set both bootstrap manager credentials and use a password of at least 12 characters',
      );
    }

    await this.prisma.user.create({
      data: {
        username,
        password: await hash(password, 12),
        role: 'Manager',
      },
    });
    this.logger.log('Created the initial manager from bootstrap credentials');
  }

  async login(credentials: LoginType) {
    const user = await this.prisma.user.findUnique({
      where: { username: credentials.username },
    });

    if (
      !user ||
      !user.isActive ||
      !(await compare(credentials.password, user.password))
    ) {
      throw new UnauthorizedException('Invalid username or password');
    }

    const publicUser: AuthenticatedUser = {
      id: user.id,
      username: user.username,
      role: user.role,
    };

    return {
      accessToken: await this.jwt.signAsync({ sub: user.id }),
      user: publicUser,
    };
  }

  async createUser(input: CreateUserType): Promise<AuthenticatedUser> {
    try {
      const user = await this.prisma.user.create({
        data: {
          ...input,
          password: await hash(input.password, 12),
        },
        select: { id: true, username: true, role: true },
      });

      return user;
    } catch (error) {
      if (
        error &&
        typeof error === 'object' &&
        'code' in error &&
        error.code === 'P2002'
      ) {
        throw new ConflictException('Username is already in use');
      }
      throw error;
    }
  }

  async listUsers() {
    return this.prisma.user.findMany({
      select: { id: true, username: true, role: true, isActive: true },
      orderBy: [{ role: 'asc' }, { username: 'asc' }],
    });
  }

  async updateUser(
    id: string,
    input: UpdateUserType,
    currentUser: AuthenticatedUser,
  ) {
    const existing = await this.prisma.user.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('User not found');
    if (
      id === currentUser.id &&
      ((input.role !== undefined && input.role !== existing.role) ||
        input.isActive === false)
    ) {
      throw new ForbiddenException(
        'You cannot disable or change your own role',
      );
    }

    const willStopBeingActiveManager =
      existing.role === 'Manager' &&
      existing.isActive &&
      ((input.role !== undefined && input.role !== 'Manager') ||
        input.isActive === false);
    if (
      willStopBeingActiveManager &&
      (await this.prisma.user.count({
        where: { role: 'Manager', isActive: true },
      })) <= 1
    ) {
      throw new ConflictException('At least one active manager must remain');
    }

    const data = {
      ...(input.username !== undefined && { username: input.username }),
      ...(input.role !== undefined && { role: input.role }),
      ...(input.isActive !== undefined && { isActive: input.isActive }),
      ...(input.password !== undefined && {
        password: await hash(input.password, 12),
      }),
    };
    try {
      const updated = await this.prisma.user.update({
        where: { id },
        data,
        select: { id: true, username: true, role: true, isActive: true },
      });
      if (existing.isActive && !updated.isActive) {
        await this.realtime.publish('user:access-revoked', { userId: id });
      }
      return updated;
    } catch (error) {
      if (error && typeof error === 'object' && 'code' in error) {
        if (error.code === 'P2002') {
          throw new ConflictException('Username is already in use');
        }
        if (error.code === 'P2025') {
          throw new NotFoundException('User not found');
        }
      }
      throw error;
    }
  }

  async removeUser(id: string, currentUser: AuthenticatedUser) {
    if (id === currentUser.id) {
      throw new ForbiddenException('You cannot delete your own account');
    }
    const existing = await this.prisma.user.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('User not found');
    if (
      existing.role === 'Manager' &&
      existing.isActive &&
      (await this.prisma.user.count({
        where: { role: 'Manager', isActive: true },
      })) <= 1
    ) {
      throw new ConflictException('At least one active manager must remain');
    }
    try {
      const deleted = await this.prisma.user.delete({
        where: { id },
        select: { id: true, username: true, role: true, isActive: true },
      });
      await this.realtime.publish('user:access-revoked', { userId: id });
      return deleted;
    } catch (error) {
      if (error && typeof error === 'object' && 'code' in error) {
        if (error.code === 'P2003') {
          throw new ConflictException(
            'This account has order or chat history; disable it instead',
          );
        }
        if (error.code === 'P2025') {
          throw new NotFoundException('User not found');
        }
      }
      throw error;
    }
  }
}
