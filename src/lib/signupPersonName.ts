import { z } from 'zod';
import type { PersonNameLabel } from './personName';

const SIGNUP_NAME = /^\p{L}[\p{L}\p{M}'’\p{Pd} ]*$/u;

export const signupPersonNameField = (label: PersonNameLabel) =>
  z.string().trim().min(1, { message: `${label} is required` })
    .transform((value) => value.normalize('NFC'))
    .refine((value) => Array.from(value).length <= 100, { message: `${label} must be at most 100 characters` })
    .refine((value) => SIGNUP_NAME.test(value), {
      message: `${label} can only contain letters, spaces, apostrophes, or hyphens`,
    });
