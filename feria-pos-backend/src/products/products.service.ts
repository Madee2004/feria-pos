
import {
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
    const product = await this.findOne(userId, id);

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
      ...dto,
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

    this.productsRepository.merge(product, changes);

    try {
      return await this.productsRepository.save(product);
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
  ): Promise<{ message: string }> {
    await this.findOne(userId, id);

    await this.productsRepository
      .createQueryBuilder()
      .softDelete()
      .where('id = :id AND "userId" = :userId', {
        id,
        userId,
      })
      .execute();

    return {
      message: `Producto ${id} eliminado lógicamente.`,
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
