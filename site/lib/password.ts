import { InputError } from './request';

export function newPassword(value: unknown, confirmation: unknown) {
  if (typeof value !== 'string' || value.length < 10 || value.length > 128) {
    throw new InputError('Пароль должен содержать от 10 до 128 символов');
  }
  if (value !== confirmation) throw new InputError('Новый пароль и подтверждение не совпадают');
  return value;
}
