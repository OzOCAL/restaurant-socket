import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { CreateProduct, UpdateProduct } from '@fil-rouge/shared';
import { PrismaService } from '../prisma/prisma.service.js';

@Injectable()
export class ProductsService {
  constructor(private readonly prisma: PrismaService) {}

  async create(data: CreateProduct) {
    const product = await this.prisma.product.create({ data });

    return this.serialize(product);
  }

  async findAll() {
    const products = await this.prisma.product.findMany({
      orderBy: { name: 'asc' },
    });

    return products.map((product) => this.serialize(product));
  }

  async findOne(id: string) {
    const product = await this.prisma.product.findUnique({ where: { id } });

    if (!product) {
      throw new NotFoundException(`Product "${id}" not found`);
    }

    return this.serialize(product);
  }

  async update(id: string, data: UpdateProduct) {
    try {
      const product = await this.prisma.product.update({
        where: { id },
        data,
      });

      return this.serialize(product);
    } catch (error) {
      this.throwNotFoundOrRethrow(error, id);
    }
  }

  async remove(id: string) {
    try {
      const product = await this.prisma.product.delete({ where: { id } });

      return this.serialize(product);
    } catch (error) {
      this.throwNotFoundOrRethrow(error, id);
    }
  }

  private serialize<T extends { price: { toNumber(): number } }>(product: T) {
    return {
      ...product,
      price: product.price.toNumber(),
    };
  }

  private throwNotFoundOrRethrow(error: unknown, id: string): never {
    if (error && typeof error === 'object' && 'code' in error) {
      if (error.code === 'P2025') {
        throw new NotFoundException(`Product "${id}" not found`);
      }
      if (error.code === 'P2003') {
        throw new ConflictException(
          `Product "${id}" is referenced by an order and cannot be deleted`,
        );
      }
    }

    throw error;
  }
}
