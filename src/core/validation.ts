import type { GameManifest } from './types/game-module';

export const ROOM_CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const ROOM_CODE_LENGTH = 6;
const GAME_ID_PATTERN = /^[a-z0-9_-]+$/;
const MAX_NICKNAME_LENGTH = 24;

export function normalizeRoomCode(raw: string): string {
  return raw.trim().toUpperCase().replace(/[\s-]+/g, '');
}

export function isValidRoomCode(code: string): boolean {
  if (code.length !== ROOM_CODE_LENGTH) {
    return false;
  }
  for (let i = 0; i < code.length; i += 1) {
    if (!ROOM_CODE_ALPHABET.includes(code[i])) {
      return false;
    }
  }
  return true;
}

export function validateNickname(
  raw: string
): { valid: true; value: string } | { valid: false; reason: string } {
  const trimmed = raw.trim();
  if (trimmed.length === 0) {
    return { valid: false, reason: 'Tên hiển thị không được để trống' };
  }
  if (trimmed.length > MAX_NICKNAME_LENGTH) {
    return {
      valid: false,
      reason: `Tên hiển thị tối đa ${MAX_NICKNAME_LENGTH} ký tự`,
    };
  }
  return { valid: true, value: trimmed };
}

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

const MIN_SUPPORTED_PLAYERS = 2;
const MAX_SUPPORTED_PLAYERS = 16;

function isValidPlayerLimit(value: unknown): value is number {
  return (
    typeof value === 'number' &&
    Number.isInteger(value) &&
    value >= MIN_SUPPORTED_PLAYERS &&
    value <= MAX_SUPPORTED_PLAYERS
  );
}

export function validateManifest(
  manifest: unknown
): { valid: true; value: GameManifest } | { valid: false; errors: string[] } {
  if (!isPlainRecord(manifest)) {
    return { valid: false, errors: ['manifest phải là một object hợp lệ'] };
  }

  const errors: string[] = [];

  if (typeof manifest.id !== 'string' || !GAME_ID_PATTERN.test(manifest.id)) {
    errors.push('id phải khớp /^[a-z0-9_-]+$/');
  }

  if (typeof manifest.name !== 'string' || manifest.name.trim().length === 0) {
    errors.push('name không được để trống');
  }

  if (
    typeof manifest.shortDescription !== 'string' ||
    manifest.shortDescription.trim().length === 0
  ) {
    errors.push('shortDescription không được để trống');
  }

  if (
    !Array.isArray(manifest.rulesSummary) ||
    manifest.rulesSummary.length === 0 ||
    manifest.rulesSummary.some((rule) => typeof rule !== 'string' || rule.trim().length === 0)
  ) {
    errors.push('rulesSummary phải có ít nhất 1 dòng luật hợp lệ');
  }

  if (!isValidPlayerLimit(manifest.minPlayers)) {
    errors.push(`minPlayers phải là số nguyên từ ${MIN_SUPPORTED_PLAYERS} đến ${MAX_SUPPORTED_PLAYERS}`);
  }

  if (!isValidPlayerLimit(manifest.maxPlayers)) {
    errors.push(`maxPlayers phải là số nguyên từ ${MIN_SUPPORTED_PLAYERS} đến ${MAX_SUPPORTED_PLAYERS}`);
  }

  if (
    isValidPlayerLimit(manifest.minPlayers) &&
    isValidPlayerLimit(manifest.maxPlayers) &&
    manifest.minPlayers > manifest.maxPlayers
  ) {
    errors.push('minPlayers không được lớn hơn maxPlayers');
  }

  if (
    typeof manifest.estimatedMinutes !== 'number' ||
    !Number.isFinite(manifest.estimatedMinutes) ||
    manifest.estimatedMinutes <= 0
  ) {
    errors.push('estimatedMinutes phải là số dương');
  }

  if (!Array.isArray(manifest.tags) || manifest.tags.some((tag) => typeof tag !== 'string')) {
    errors.push('tags phải là mảng chuỗi');
  }

  if (typeof manifest.supportsBots !== 'boolean') {
    errors.push('supportsBots phải là boolean');
  }

  if (manifest.botDifficulties !== undefined) {
    if (
      !Array.isArray(manifest.botDifficulties) ||
      manifest.botDifficulties.length === 0 ||
      manifest.botDifficulties.some((diff) => diff !== 'easy' && diff !== 'normal')
    ) {
      errors.push("botDifficulties chỉ chấp nhận 'easy' | 'normal'");
    }
  }

  if (
    manifest.renderMode !== undefined &&
    manifest.renderMode !== '2d' &&
    manifest.renderMode !== '3d'
  ) {
    errors.push("renderMode chỉ chấp nhận '2d' hoặc '3d'");
  }

  if (!isPlainRecord(manifest.defaultConfig)) {
    errors.push('defaultConfig phải là một object');
  }

  if (manifest.isInternalDemo !== undefined && typeof manifest.isInternalDemo !== 'boolean') {
    errors.push('isInternalDemo phải là boolean');
  }

  if (errors.length > 0) {
    return { valid: false, errors };
  }

  return { valid: true, value: manifest as unknown as GameManifest };
}
