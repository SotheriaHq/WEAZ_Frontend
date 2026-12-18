import { z } from 'zod';
import type { PersonNameLabel } from './personName';

export const signupPersonNameField = (label: PersonNameLabel) =>
  z.string().trim().min(1, { message: `${label} is required` })
    .transform((value) => value.normalize('NFC'));
