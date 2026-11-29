import { Body, Controller, Get, HttpStatus, Put } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { type Preferences, preferencesSchema, type Profile, profileSchema } from '@radar/shared';

import { type AuthenticatedUser, CurrentUser } from '../auth/authenticated-user';
import { ApiErrors, ApiZodBody, ApiZodResponse } from '../common/zod/zod-openapi';
import { ZodValidationPipe } from '../common/zod/zod-validation.pipe';
import { ProfilesService } from './profiles.service';

@ApiTags('profiles')
@ApiBearerAuth()
@ApiErrors(HttpStatus.UNAUTHORIZED)
@Controller('profile')
export class ProfilesController {
  constructor(private readonly profiles: ProfilesService) {}

  @Get()
  @ApiOperation({ summary: 'Preferências, currículo base e situação do perfil' })
  @ApiZodResponse(HttpStatus.OK, profileSchema)
  get(@CurrentUser() user: AuthenticatedUser): Promise<Profile> {
    return this.profiles.get(user.id);
  }

  @Put('preferences')
  @ApiOperation({
    summary: 'Salva as preferências de busca',
    description: 'Substitui todas as preferências. Lista vazia significa "tanto faz".',
  })
  @ApiZodBody(preferencesSchema)
  @ApiZodResponse(HttpStatus.OK, profileSchema)
  @ApiErrors(HttpStatus.BAD_REQUEST)
  savePreferences(
    @CurrentUser() user: AuthenticatedUser,
    @Body(new ZodValidationPipe(preferencesSchema)) preferences: Preferences,
  ): Promise<Profile> {
    return this.profiles.savePreferences(user.id, preferences);
  }
}
