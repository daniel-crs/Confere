import { Injectable } from '@nestjs/common';

export type PostalAddress = {
  street: string;
  neighborhood: string;
  city: string;
  uf: string;
};

export abstract class PostalCodeLookup {
  abstract lookup(postalCode: string): Promise<PostalAddress | undefined>;
}

const AVENIDA_PAULISTA: PostalAddress = {
  street: 'Avenida Paulista',
  neighborhood: 'Bela Vista',
  city: 'São Paulo',
  uf: 'SP',
};

@Injectable()
export class KnownPostalCodeLookup extends PostalCodeLookup {
  lookup(postalCode: string): Promise<PostalAddress | undefined> {
    if (postalCode === '01310100') {
      return Promise.resolve({ ...AVENIDA_PAULISTA });
    }
    return Promise.resolve(undefined);
  }
}
