import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../prisma.service';
import { CacheService, CACHE_KEYS } from '../cache/cache.service';
import { CreateCategoryDto } from './dto/create-category.dto';
import { UpdateCategoryDto } from './dto/update-category.dto';
import { CreateProductDto } from './dto/create-product.dto';
import { UpdateProductDto } from './dto/update-product.dto';
import { CreateOptionGroupDto } from './dto/create-option-group.dto';
import { CreateOptionDto } from './dto/create-option.dto';

function slugify(name: string): string {
  return name
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .trim()
    .replace(/\s+/g, '-')
    .replace(/[^\w-]/g, '')
    .replace(/-+/g, '-');
}

function mapCategory(c: any) {
  return {
    id: c.id,
    name: c.name,
    slug: c.slug,
    imageUrl: c.imageUrl ?? null,
    isActive: c.isActive,
    sortOrder: c.sortOrder ?? 0,
    productCount: c._count?.products ?? undefined,
  };
}

function mapOption(o: any) {
  return {
    id: o.id,
    name: o.name,
    extraPrice: Number(o.extraPrice),
    isAvailable: o.isAvailable,
    sortOrder: o.sortOrder,
    imageUrl: o.imageUrl ?? null,
  };
}

function mapOptionGroup(g: any, sortOverride?: number) {
  return {
    id: g.id,
    name: g.name,
    isRequired: g.isRequired,
    minSelections: g.minSelections,
    maxSelections: g.maxSelections,
    sortOrder: sortOverride ?? g.sortOrder,
    isActive: g.isActive ?? true,
    isLibrary: g.isLibrary ?? false,
    options: (g.options ?? []).map(mapOption),
  };
}

function mapComponent(c: any) {
  return {
    id: c.id,
    childProductId: c.childProductId,
    quantity: c.quantity,
    sortOrder: c.sortOrder,
    name: c.child?.name ?? null,
    imageUrl: c.child?.imageUrl ?? null,
    price: c.child?.price == null ? null : Number(c.child.price),
  };
}

const PRODUCT_INCLUDE = {
  category: true,
  optionGroups: {
    orderBy: { sortOrder: 'asc' as const },
    include: {
      options: { orderBy: { sortOrder: 'asc' as const } },
    },
  },
  optionGroupLinks: {
    orderBy: { sortOrder: 'asc' as const },
    include: {
      optionGroup: {
        include: { options: { orderBy: { sortOrder: 'asc' as const } } },
      },
    },
  },
  components: {
    orderBy: { sortOrder: 'asc' as const },
    include: {
      child: { select: { id: true, name: true, imageUrl: true, price: true } },
    },
  },
};

const CACHE_TTL = 120; // segundos

@Injectable()
export class ProductsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly cache: CacheService,
  ) {}

  /** Borra la caché del menú público (productos). Llamar tras cualquier escritura. */
  private invalidateProducts() {
    return this.cache.del(CACHE_KEYS.products);
  }

  /** Categorías y productos (el menú embebe el nombre de la categoría). */
  private invalidateCategories() {
    return this.cache.del(CACHE_KEYS.categories, CACHE_KEYS.products);
  }

  // ─── Private product mapper ────────────────────────────────────────────────

  private mapProduct(product: any) {
    // Grupos PRIVADOS (dueño directo) + grupos de BIBLIOTECA enganchados (activos),
    // fusionados en una sola lista ordenada → el menú recibe el mismo formato.
    const privateGroups = (product.optionGroups ?? []).map((g: any) => mapOptionGroup(g));
    const libraryGroups = (product.optionGroupLinks ?? [])
      .filter((l: any) => l.optionGroup && l.optionGroup.isActive !== false)
      .map((l: any) => mapOptionGroup(l.optionGroup, l.sortOrder));
    const optionGroups = [...privateGroups, ...libraryGroups].sort(
      (a, b) => a.sortOrder - b.sortOrder,
    );

    return {
      id: product.id,
      name: product.name,
      description: product.description ?? null,
      includes: product.includes ?? null,
      imageUrl: product.imageUrl ?? null,
      categoryId: product.categoryId,
      category: product.category?.name ?? null,
      price: product.price == null ? null : Number(product.price),
      status: product.isAvailable ? 'active' : 'inactive',
      isAvailable: product.isAvailable,
      optionGroups,
      components: (product.components ?? []).map(mapComponent),
      isCombo: (product.components ?? []).length > 0,
      createdAt: product.createdAt,
      updatedAt: product.updatedAt,
    };
  }

  // ─── Categories — public ───────────────────────────────────────────────────

  async findAllCategories() {
    return this.cache.getOrSet(CACHE_KEYS.categories, CACHE_TTL, async () => {
      const categories = await this.prisma.category.findMany({
        where: { isActive: true },
        orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
      });
      return categories.map(mapCategory);
    });
  }

  // ─── Categories — admin ────────────────────────────────────────────────────

  async findAllCategoriesAdmin() {
    const categories = await this.prisma.category.findMany({
      orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
      include: { _count: { select: { products: true } } },
    });
    return categories.map(mapCategory);
  }

  async createCategory(dto: CreateCategoryDto) {
    const slug = dto.slug?.trim() || slugify(dto.name);
    try {
      const created = await this.prisma.category.create({
        data: {
          name: dto.name.trim(),
          slug,
          imageUrl: dto.imageUrl?.trim() || null,
          sortOrder: dto.sortOrder ?? 0,
        },
      });
      await this.invalidateCategories();
      return mapCategory(created);
    } catch (e: any) {
      if (e.code === 'P2002') {
        throw new ConflictException(`El slug "${slug}" ya está en uso.`);
      }
      throw e;
    }
  }

  async updateCategory(id: string, dto: UpdateCategoryDto) {
    const existing = await this.prisma.category.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException(`Category ${id} not found`);

    try {
      const updated = await this.prisma.category.update({
        where: { id },
        data: {
          ...(dto.name !== undefined && { name: dto.name.trim() }),
          ...(dto.slug !== undefined && { slug: dto.slug.trim() }),
          ...(dto.isActive !== undefined && { isActive: dto.isActive }),
          ...(dto.imageUrl !== undefined && {
            imageUrl: dto.imageUrl?.trim() || null,
          }),
          ...(dto.sortOrder !== undefined && { sortOrder: dto.sortOrder }),
        },
      });
      await this.invalidateCategories();
      return mapCategory(updated);
    } catch (e: any) {
      if (e.code === 'P2002') {
        throw new ConflictException('El slug ya está en uso por otra categoría.');
      }
      throw e;
    }
  }

  async softDeleteCategory(id: string) {
    const existing = await this.prisma.category.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException(`Category ${id} not found`);

    await this.prisma.category.update({
      where: { id },
      data: { isActive: false },
    });
    await this.invalidateCategories();
    return { message: `Category ${id} deactivated` };
  }

  // ─── Products ──────────────────────────────────────────────────────────────

  async findAllProducts() {
    return this.cache.getOrSet(CACHE_KEYS.products, CACHE_TTL, async () => {
      const products = await this.prisma.product.findMany({
        where: { isAvailable: true },
        include: PRODUCT_INCLUDE,
        orderBy: { createdAt: 'desc' },
      });
      return products.map((p) => this.mapProduct(p));
    });
  }

  async findAllProductsAdmin() {
    const products = await this.prisma.product.findMany({
      include: PRODUCT_INCLUDE,
      orderBy: { createdAt: 'desc' },
    });
    return products.map((p) => this.mapProduct(p));
  }

  async findOneProduct(id: string) {
    const product = await this.prisma.product.findUnique({
      where: { id },
      include: PRODUCT_INCLUDE,
    });

    if (!product) throw new NotFoundException(`Product ${id} not found`);

    return this.mapProduct(product);
  }

  async create(dto: CreateProductDto) {
    const { optionGroups, optionGroupIds, components, ...productFields } = dto;

    const created = await this.prisma.$transaction(async (tx) => {
      const product = await tx.product.create({
        data: {
          name: productFields.name,
          description: productFields.description,
          includes: productFields.includes,
          imageUrl: productFields.imageUrl,
          categoryId: productFields.categoryId,
          price: productFields.price,
          isAvailable: productFields.isAvailable ?? true,
          ...(optionGroups?.length && {
            optionGroups: {
              create: optionGroups.map((g, gi) => ({
                name: g.name,
                isRequired: g.isRequired ?? true,
                minSelections: g.minSelections ?? 1,
                maxSelections: g.maxSelections ?? 1,
                sortOrder: g.sortOrder ?? gi,
                options: {
                  create: (g.options ?? []).map((o, oi) => ({
                    name: o.name,
                    extraPrice: o.extraPrice ?? 0,
                    isAvailable: o.isAvailable ?? true,
                    sortOrder: o.sortOrder ?? oi,
                    ...(o.imageUrl && { imageUrl: o.imageUrl }),
                  })),
                },
              })),
            },
          }),
        },
      });

      if (optionGroupIds?.length) {
        await tx.productOptionGroup.createMany({
          data: optionGroupIds.map((gid, i) => ({
            productId: product.id,
            optionGroupId: gid,
            sortOrder: 100 + i,
          })),
          skipDuplicates: true,
        });
      }

      if (components?.length) {
        await tx.productComponent.createMany({
          data: components.map((c, i) => ({
            parentProductId: product.id,
            childProductId: c.childProductId,
            quantity: c.quantity ?? 1,
            sortOrder: c.sortOrder ?? i,
          })),
          skipDuplicates: true,
        });
      }

      return tx.product.findUniqueOrThrow({ where: { id: product.id }, include: PRODUCT_INCLUDE });
    });

    await this.invalidateProducts();
    return this.mapProduct(created);
  }

  async update(id: string, dto: UpdateProductDto) {
    await this.findOneProduct(id);

    const { optionGroups, optionGroupIds, components, ...productFields } = dto;

    const updated = await this.prisma.$transaction(async (tx) => {
      await tx.product.update({
        where: { id },
        data: {
          ...(productFields.name !== undefined && { name: productFields.name }),
          ...(productFields.description !== undefined && { description: productFields.description }),
          ...(productFields.includes !== undefined && { includes: productFields.includes }),
          ...(productFields.imageUrl !== undefined && { imageUrl: productFields.imageUrl }),
          ...(productFields.categoryId !== undefined && { categoryId: productFields.categoryId }),
          ...(productFields.price !== undefined && { price: productFields.price }),
          ...(productFields.isAvailable !== undefined && { isAvailable: productFields.isAvailable }),
        },
      });

      // Solo tocamos los grupos de opciones si el payload los incluye.
      // Estrategia replace-all: borramos los existentes (cascada elimina sus Options)
      // y recreamos desde el payload. Así se agregan/editan/eliminan en un solo paso.
      if (optionGroups !== undefined) {
        await tx.optionGroup.deleteMany({ where: { productId: id } });

        for (const [gi, g] of optionGroups.entries()) {
          await tx.optionGroup.create({
            data: {
              productId: id,
              name: g.name,
              isRequired: g.isRequired ?? true,
              minSelections: g.minSelections ?? 1,
              maxSelections: g.maxSelections ?? 1,
              sortOrder: g.sortOrder ?? gi,
              options: {
                create: (g.options ?? []).map((o, oi) => ({
                  name: o.name,
                  extraPrice: o.extraPrice ?? 0,
                  isAvailable: o.isAvailable ?? true,
                  sortOrder: o.sortOrder ?? oi,
                  ...(o.imageUrl && { imageUrl: o.imageUrl }),
                })),
              },
            },
          });
        }
      }

      // Grupos de BIBLIOTECA enganchados: sincroniza los vínculos (no toca los
      // grupos compartidos en sí, solo el enganche de ESTE producto).
      if (optionGroupIds !== undefined) {
        await tx.productOptionGroup.deleteMany({ where: { productId: id } });
        if (optionGroupIds.length) {
          await tx.productOptionGroup.createMany({
            data: optionGroupIds.map((gid, i) => ({
              productId: id,
              optionGroupId: gid,
              sortOrder: 100 + i,
            })),
            skipDuplicates: true,
          });
        }
      }

      // Componentes del combo: replace-all.
      if (components !== undefined) {
        await tx.productComponent.deleteMany({ where: { parentProductId: id } });
        if (components.length) {
          await tx.productComponent.createMany({
            data: components.map((c, i) => ({
              parentProductId: id,
              childProductId: c.childProductId,
              quantity: c.quantity ?? 1,
              sortOrder: c.sortOrder ?? i,
            })),
            skipDuplicates: true,
          });
        }
      }

      return tx.product.findUniqueOrThrow({
        where: { id },
        include: PRODUCT_INCLUDE,
      });
    });

    await this.invalidateProducts();
    return this.mapProduct(updated);
  }

  async softDelete(id: string) {
    await this.findOneProduct(id);
    await this.prisma.product.update({
      where: { id },
      data: { isAvailable: false },
    });
    await this.invalidateProducts();
    return { message: `Product ${id} deactivated` };
  }

  async hardDelete(id: string) {
    await this.findOneProduct(id);
    await this.prisma.product.delete({ where: { id } });
    await this.invalidateProducts();
    return { message: `Product ${id} permanently deleted` };
  }

  // ─── Biblioteca de grupos reutilizables ──────────────────────────────────────

  /** Lista los grupos de biblioteca (reutilizables) con sus opciones. */
  async listLibraryGroups() {
    const groups = await this.prisma.optionGroup.findMany({
      where: { isLibrary: true },
      orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
      include: { options: { orderBy: { sortOrder: 'asc' } } },
    });
    return groups.map((g) => mapOptionGroup(g));
  }

  /** Crea un grupo de biblioteca (sin producto dueño, reutilizable en varios). */
  async createLibraryGroup(dto: CreateOptionGroupDto) {
    const group = await this.prisma.optionGroup.create({
      data: {
        productId: null,
        isLibrary: true,
        isActive: dto.isActive ?? true,
        name: dto.name,
        isRequired: dto.isRequired ?? true,
        minSelections: dto.minSelections ?? 1,
        maxSelections: dto.maxSelections ?? 1,
        sortOrder: dto.sortOrder ?? 0,
        options: {
          create: (dto.options ?? []).map((o, i) => ({
            name: o.name,
            extraPrice: o.extraPrice ?? 0,
            isAvailable: o.isAvailable ?? true,
            sortOrder: o.sortOrder ?? i,
            ...(o.imageUrl && { imageUrl: o.imageUrl }),
          })),
        },
      },
      include: { options: { orderBy: { sortOrder: 'asc' } } },
    });
    await this.invalidateProducts();
    return mapOptionGroup(group);
  }

  // ─── OptionGroups ──────────────────────────────────────────────────────────

  async createOptionGroup(productId: string, dto: CreateOptionGroupDto) {
    await this.findOneProduct(productId);

    const group = await this.prisma.optionGroup.create({
      data: {
        productId,
        name: dto.name,
        isRequired: dto.isRequired ?? true,
        minSelections: dto.minSelections ?? 1,
        maxSelections: dto.maxSelections ?? 1,
        sortOrder: dto.sortOrder ?? 0,
        options: {
          create: (dto.options ?? []).map((o, i) => ({
            name: o.name,
            extraPrice: o.extraPrice ?? 0,
            isAvailable: o.isAvailable ?? true,
            sortOrder: o.sortOrder ?? i,
            ...(o.imageUrl && { imageUrl: o.imageUrl }),
          })),
        },
      },
      include: { options: { orderBy: { sortOrder: 'asc' } } },
    });

    await this.invalidateProducts();
    return mapOptionGroup(group);
  }

  async updateOptionGroup(groupId: string, dto: Partial<CreateOptionGroupDto>) {
    const existing = await this.prisma.optionGroup.findUnique({ where: { id: groupId } });
    if (!existing) throw new NotFoundException(`OptionGroup ${groupId} not found`);

    const updated = await this.prisma.optionGroup.update({
      where: { id: groupId },
      data: {
        ...(dto.name !== undefined && { name: dto.name }),
        ...(dto.isRequired !== undefined && { isRequired: dto.isRequired }),
        ...(dto.minSelections !== undefined && { minSelections: dto.minSelections }),
        ...(dto.maxSelections !== undefined && { maxSelections: dto.maxSelections }),
        ...(dto.sortOrder !== undefined && { sortOrder: dto.sortOrder }),
        ...(dto.isActive !== undefined && { isActive: dto.isActive }),
      },
      include: { options: { orderBy: { sortOrder: 'asc' } } },
    });

    await this.invalidateProducts();
    return mapOptionGroup(updated);
  }

  async deleteOptionGroup(groupId: string) {
    const existing = await this.prisma.optionGroup.findUnique({ where: { id: groupId } });
    if (!existing) throw new NotFoundException(`OptionGroup ${groupId} not found`);

    await this.prisma.optionGroup.delete({ where: { id: groupId } });
    await this.invalidateProducts();
    return { message: `OptionGroup ${groupId} deleted` };
  }

  // ─── Options ───────────────────────────────────────────────────────────────

  async createOption(groupId: string, dto: CreateOptionDto) {
    const group = await this.prisma.optionGroup.findUnique({ where: { id: groupId } });
    if (!group) throw new NotFoundException(`OptionGroup ${groupId} not found`);

    const option = await this.prisma.option.create({
      data: {
        groupId,
        name: dto.name,
        extraPrice: dto.extraPrice ?? 0,
        isAvailable: dto.isAvailable ?? true,
        sortOrder: dto.sortOrder ?? 0,
        ...(dto.imageUrl && { imageUrl: dto.imageUrl }),
      },
    });

    await this.invalidateProducts();
    return mapOption(option);
  }

  async updateOption(groupId: string, optionId: string, dto: Partial<CreateOptionDto>) {
    const option = await this.prisma.option.findFirst({
      where: { id: optionId, groupId },
    });
    if (!option) throw new NotFoundException(`Option ${optionId} not found in group ${groupId}`);

    const updated = await this.prisma.option.update({
      where: { id: optionId },
      data: {
        ...(dto.name !== undefined && { name: dto.name }),
        ...(dto.extraPrice !== undefined && { extraPrice: dto.extraPrice }),
        ...(dto.isAvailable !== undefined && { isAvailable: dto.isAvailable }),
        ...(dto.sortOrder !== undefined && { sortOrder: dto.sortOrder }),
        ...(dto.imageUrl !== undefined && { imageUrl: dto.imageUrl || null }),
      },
    });

    await this.invalidateProducts();
    return mapOption(updated);
  }

  async deleteOption(groupId: string, optionId: string) {
    const option = await this.prisma.option.findFirst({
      where: { id: optionId, groupId },
    });
    if (!option) throw new NotFoundException(`Option ${optionId} not found in group ${groupId}`);

    await this.prisma.option.delete({ where: { id: optionId } });
    await this.invalidateProducts();
    return { message: `Option ${optionId} deleted` };
  }
}
