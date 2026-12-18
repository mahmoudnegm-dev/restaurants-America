'use strict';

/** Small hand-written validators - keeps the dependency list at one package. */

class ValidationError extends Error {
  constructor(message) {
    super(message);
    this.name = 'ValidationError';
    this.status = 400;
  }
}

function text(value, { field, min = 0, max = 500, required = true } = {}) {
  if (value === undefined || value === null) value = '';
  if (typeof value !== 'string') throw new ValidationError(`${field} must be text.`);
  const trimmed = value.trim().replace(/\s+/g, ' ');
  if (required && trimmed.length < Math.max(min, 1)) {
    throw new ValidationError(`${field} is required.`);
  }
  if (trimmed.length < min) throw new ValidationError(`${field} is too short.`);
  if (trimmed.length > max) throw new ValidationError(`${field} must be ${max} characters or fewer.`);
  return trimmed;
}

function multiline(value, { field, max = 1000, required = false } = {}) {
  if (value === undefined || value === null) value = '';
  if (typeof value !== 'string') throw new ValidationError(`${field} must be text.`);
  const trimmed = value.trim();
  if (required && !trimmed) throw new ValidationError(`${field} is required.`);
  if (trimmed.length > max) throw new ValidationError(`${field} must be ${max} characters or fewer.`);
  return trimmed;
}

function email(value, { field = 'Email', required = true } = {}) {
  const raw = (value || '').trim();
  if (!raw) {
    if (required) throw new ValidationError(`${field} is required.`);
    return '';
  }
  if (raw.length > 160 || !/^[^\s@]+@[^\s@]+\.[a-z]{2,}$/i.test(raw)) {
    throw new ValidationError(`${field} does not look like a valid email address.`);
  }
  return raw;
}

function phone(value, { field = 'Phone number', required = true } = {}) {
  const raw = String(value || '').trim();
  if (!raw) {
    if (required) throw new ValidationError(`${field} is required.`);
    return '';
  }
  const digits = raw.replace(/[^\d]/g, '');
  if (digits.length < 7 || digits.length > 15) {
    throw new ValidationError(`${field} does not look like a valid phone number.`);
  }
  return raw;
}

function money(value, { field, min = 0, max = 10000 } = {}) {
  const number = Number(value);
  if (!Number.isFinite(number)) throw new ValidationError(`${field} must be a number.`);
  if (number < min) throw new ValidationError(`${field} must be at least ${min}.`);
  if (number > max) throw new ValidationError(`${field} must be at most ${max}.`);
  return Math.round(number * 100) / 100;
}

function integer(value, { field, min = 1, max = 99 } = {}) {
  const number = Number(value);
  if (!Number.isInteger(number)) throw new ValidationError(`${field} must be a whole number.`);
  if (number < min || number > max) throw new ValidationError(`${field} must be between ${min} and ${max}.`);
  return number;
}

function isoDate(value, { field = 'Date', allowToday = true } = {}) {
  const raw = String(value || '').trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(raw)) throw new ValidationError(`${field} must use the YYYY-MM-DD format.`);
  const parsed = new Date(`${raw}T12:00:00Z`);
  if (Number.isNaN(parsed.getTime())) throw new ValidationError(`${field} is not a real date.`);
  const today = new Date();
  const todayIso = new Date(Date.UTC(today.getFullYear(), today.getMonth(), today.getDate()))
    .toISOString()
    .slice(0, 10);
  if (!allowToday && raw <= todayIso) throw new ValidationError(`${field} must be in the future.`);
  if (raw < todayIso) throw new ValidationError(`${field} cannot be in the past.`);
  const horizon = new Date(Date.now() + 120 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
  if (raw > horizon) throw new ValidationError('Reservations are open up to 120 days ahead.');
  return raw;
}

function timeSlot(value, { field = 'Time', open = '11:00', close = '22:30' } = {}) {
  const raw = String(value || '').trim();
  if (!/^\d{2}:\d{2}$/.test(raw)) throw new ValidationError(`${field} must use the HH:MM format.`);
  const [hours, minutes] = raw.split(':').map(Number);
  if (hours > 23 || minutes > 59) throw new ValidationError(`${field} is not a real time.`);
  if (raw < open || raw > close) {
    throw new ValidationError(`We take tables between ${open} and ${close}.`);
  }
  return raw;
}

function oneOf(value, allowed, { field = 'Value' } = {}) {
  const raw = String(value || '').trim();
  if (!allowed.includes(raw)) {
    throw new ValidationError(`${field} must be one of: ${allowed.join(', ')}.`);
  }
  return raw;
}

module.exports = {
  ValidationError,
  text,
  multiline,
  email,
  phone,
  money,
  integer,
  isoDate,
  timeSlot,
  oneOf
};
