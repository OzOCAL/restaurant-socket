import {
  Controller,
  Get,
  Post,
  Body,
  Patch,
  Param,
  Delete,
  UseGuards,
} from '@nestjs/common';
import { ProductsService } from './products.service.js';
import { CreateProduct, UpdateProduct } from '@fil-rouge/shared';
import { JwtAuthGuard } from '../auth/jwt-auth.guard.js';
import { Roles } from '../auth/roles.decorator.js';
import { RolesGuard } from '../auth/roles.guard.js';
import { parseBody } from '../common/parse-body.js';

@Controller('products')
@UseGuards(JwtAuthGuard)
export class ProductsController {
  constructor(private readonly productsService: ProductsService) {}

  @Post()
  @UseGuards(RolesGuard)
  @Roles('Manager')
  create(@Body() body: unknown) {
    return this.productsService.create(parseBody(CreateProduct, body));
  }

  @Get()
  findAll() {
    return this.productsService.findAll();
  }

  @Get(':id')
  findOne(@Param('id') id: string) {
    return this.productsService.findOne(id);
  }

  @Patch(':id')
  @UseGuards(RolesGuard)
  @Roles('Manager')
  update(@Param('id') id: string, @Body() body: unknown) {
    return this.productsService.update(id, parseBody(UpdateProduct, body));
  }

  @Delete(':id')
  @UseGuards(RolesGuard)
  @Roles('Manager')
  remove(@Param('id') id: string) {
    return this.productsService.remove(id);
  }
}
