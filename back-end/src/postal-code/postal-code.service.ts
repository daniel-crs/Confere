import { BadRequestException, Injectable } from '@nestjs/common';
import { ResourceNotFoundException } from '../http/contract-exception.filter.js';
import { PostalCodeLookup, type PostalAddress } from './postal-code-lookup.js';

const INVALID_POSTAL_CODE = 'CEP inválido.';
const POSTAL_CODE_NOT_FOUND = 'CEP não encontrado.';
const EIGHT_DIGITS = /^\d{8}$/;

export type PostalCodeView = {
  postal_code: string;
  street: string;
  neighborhood: string;
  city: string;
  uf: string;
};

@Injectable()
export class PostalCodeService {
  constructor(private readonly postalCodes: PostalCodeLookup) {}

  async find(postalCode: string): Promise<PostalCodeView> {
    if (!EIGHT_DIGITS.test(postalCode)) {
      throw invalidPostalCode();
    }
    const address = await this.lookupAddress(postalCode);
    if (!address) {
      throw new ResourceNotFoundException(POSTAL_CODE_NOT_FOUND);
    }
    return toView(postalCode, address);
  }

  private async lookupAddress(
    postalCode: string,
  ): Promise<PostalAddress | undefined> {
    try {
      return await this.postalCodes.lookup(postalCode);
    } catch {
      // Falha de leitura conta como ausência de retorno.
      return undefined;
    }
  }
}

function invalidPostalCode(): BadRequestException {
  return new BadRequestException({
    fields: [{ name: 'postal_code', message: INVALID_POSTAL_CODE }],
  });
}

function toView(postalCode: string, address: PostalAddress): PostalCodeView {
  return {
    postal_code: postalCode,
    street: address.street,
    neighborhood: address.neighborhood,
    city: address.city,
    uf: address.uf,
  };
}
