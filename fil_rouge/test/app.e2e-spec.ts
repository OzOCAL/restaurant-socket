import { INestApplication } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Test, TestingModule } from '@nestjs/testing';
import request from 'supertest';
import { App } from 'supertest/types';
import { AppModule } from '../src/app.module.js';
import { PrismaService } from '../src/prisma/prisma.service.js';

describe('Restaurant API (e2e)', () => {
  let app: INestApplication<App>;
  let jwt: JwtService;
  const manager = {
    id: 'manager-1',
    username: 'manager',
    role: 'Manager',
    isActive: true,
  };
  const waiter = {
    id: 'waiter-1',
    username: 'waiter',
    role: 'Waiter',
    isActive: true,
  };
  const prisma = {
    user: {
      count: vi.fn().mockResolvedValue(2),
      findMany: vi.fn().mockResolvedValue([manager, waiter]),
      findUnique: vi.fn(({ where }: { where: { id?: string } }) =>
        Promise.resolve(where.id === waiter.id ? waiter : manager),
      ),
      create: vi.fn(),
    },
    product: {
      create: vi.fn(),
      findMany: vi.fn().mockResolvedValue([]),
      findUnique: vi.fn(),
      update: vi.fn(),
      delete: vi.fn(),
    },
    order: {
      create: vi.fn(),
      count: vi.fn().mockResolvedValue(0),
      findMany: vi.fn().mockResolvedValue([]),
      findUnique: vi.fn(),
      updateMany: vi.fn(),
    },
    message: { findMany: vi.fn(), findUnique: vi.fn(), create: vi.fn() },
    realtimeEvent: { create: vi.fn(), update: vi.fn(), findMany: vi.fn() },
  };

  beforeAll(async () => {
    process.env.JWT_SECRET = 'test-secret-with-at-least-thirty-two-characters';
    delete process.env.BOOTSTRAP_MANAGER_USERNAME;
    delete process.env.BOOTSTRAP_MANAGER_PASSWORD;

    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(PrismaService)
      .useValue(prisma)
      .compile();

    app = moduleFixture.createNestApplication({ logger: false });
    await app.init();
    jwt = app.get(JwtService);
  });

  afterAll(async () => {
    if (app) await app.close();
  });

  it('rejects unauthenticated access to the order board', async () => {
    await request(app.getHttpServer()).get('/orders').expect(401);
  });

  it('returns the authenticated role from the session endpoint', async () => {
    const accessToken = await jwt.signAsync({ sub: manager.id });

    await request(app.getHttpServer())
      .get('/auth/me')
      .set('Authorization', `Bearer ${accessToken}`)
      .expect(200)
      .expect({
        id: manager.id,
        username: manager.username,
        role: manager.role,
      });
  });

  it('prevents a waiter from creating products', async () => {
    const accessToken = await jwt.signAsync({ sub: waiter.id });

    await request(app.getHttpServer())
      .post('/products')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({
        name: 'Soupe',
        description: '',
        price: 7.5,
        category: 'Starter',
      })
      .expect(403);
  });

  it('allows a manager to list team accounts', async () => {
    const accessToken = await jwt.signAsync({ sub: manager.id });

    await request(app.getHttpServer())
      .get('/auth/users')
      .set('Authorization', ['Bearer ', accessToken].join(''))
      .expect(200)
      .expect([manager, waiter]);
  });

  it('prevents a waiter from listing team accounts', async () => {
    const accessToken = await jwt.signAsync({ sub: waiter.id });

    await request(app.getHttpServer())
      .get('/auth/users')
      .set('Authorization', ['Bearer ', accessToken].join(''))
      .expect(403);
  });
});
