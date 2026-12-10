import { BadRequestException } from '@nestjs/common';
import { ResourceNotFoundException } from '../http/contract-exception.filter.js';
import {
  KnownPostalCodeLookup,
  type PostalCodeLookup,
} from './postal-code-lookup.js';
import { PostalCodeService } from './postal-code.service.js';

const AVENIDA_PAULISTA = {
  postal_code: '01310100',
  street: 'Avenida Paulista',
  neighborhood: 'Bela Vista',
  city: 'São Paulo',
  uf: 'SP',
};

describe('KnownPostalCodeLookup', () => {
  const lookup = new KnownPostalCodeLookup();

  it('devolve a Avenida Paulista para 01310100', async () => {
    await expect(lookup.lookup('01310100')).resolves.toEqual({
      street: 'Avenida Paulista',
      neighborhood: 'Bela Vista',
      city: 'São Paulo',
      uf: 'SP',
    });
  });

  it('devolve ausência para 00000000', async () => {
    await expect(lookup.lookup('00000000')).resolves.toBeUndefined();
  });
});

describe('PostalCodeService', () => {
  const lookup = vi.fn<PostalCodeLookup['lookup']>();
  const service = new PostalCodeService({ lookup });

  beforeEach(() => {
    lookup.mockReset();
  });

  it('responde os cinco campos quando há retorno', async () => {
    lookup.mockResolvedValue({
      street: 'Avenida Paulista',
      neighborhood: 'Bela Vista',
      city: 'São Paulo',
      uf: 'SP',
    });

    await expect(service.find('01310100')).resolves.toEqual(AVENIDA_PAULISTA);
    expect(lookup).toHaveBeenCalledWith('01310100');
  });

  it('responde ausência quando o porto não tem retorno', async () => {
    lookup.mockResolvedValue(undefined);

    await expect(service.find('00000000')).rejects.toThrow(
      new ResourceNotFoundException('CEP não encontrado.'),
    );
  });

  it('trata falha de leitura como ausência', async () => {
    lookup.mockRejectedValue(new Error('leitura indisponível'));

    await expect(service.find('01310100')).rejects.toEqual(
      new ResourceNotFoundException('CEP não encontrado.'),
    );
  });

  it('recusa path fora de 8 dígitos sem consultar o porto', async () => {
    await expect(service.find('01310-100')).rejects.toBeInstanceOf(
      BadRequestException,
    );
    await expect(service.find('123')).rejects.toEqual(
      new BadRequestException({
        fields: [{ name: 'postal_code', message: 'CEP inválido.' }],
      }),
    );
    expect(lookup).not.toHaveBeenCalled();
  });
});
