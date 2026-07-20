/*
 * formatters.test.ts — Vitest suite for the display helpers in formatters.ts.
 *
 * These are the only pure functions in the client, which makes them the
 * high-value unit-test target: everything else is React rendering or thin
 * axios wrappers. Run with `npm test` (vitest run).
 */
import { describe, expect, it } from 'vitest';
import { formatDateTime, formatUserName, parentFolder, pathArea, shortName } from './formatters';

describe('formatDateTime', () => {
    it('returns the placeholder for missing values', () => {
        expect(formatDateTime(undefined)).toBe('--');
        expect(formatDateTime(null)).toBe('--');
        expect(formatDateTime('')).toBe('--');
    });

    it('returns the placeholder for unparseable values instead of "Invalid Date"', () => {
        expect(formatDateTime('not a date')).toBe('--');
    });

    it('formats a valid ISO string using the current locale', () => {
        const out = formatDateTime('2026-01-05T09:30:00');
        expect(out).not.toBe('--');
        expect(out).toContain('2026');   // locale-agnostic: the year always appears
    });
});

describe('formatUserName', () => {
    it('returns an empty string for missing input', () => {
        expect(formatUserName(undefined)).toBe('');
        expect(formatUserName('')).toBe('');
    });

    it('strips the domain and title-cases first.last accounts', () => {
        expect(formatUserName('CONTOSO\\jane.doe')).toBe('Jane Doe');
    });

    it('handles accounts without a domain prefix', () => {
        expect(formatUserName('jane.doe')).toBe('Jane Doe');
    });

    it('title-cases single-word accounts as one word', () => {
        expect(formatUserName('JDOE')).toBe('Jdoe');
    });

    it('ignores empty segments from doubled or trailing dots', () => {
        expect(formatUserName('jane..doe.')).toBe('Jane Doe');
    });
});

describe('pathArea', () => {
    it('returns the first path segment', () => {
        expect(pathArea('/Sales/Regional Reports/My Report')).toBe('Sales');
    });

    it('trims stray whitespace in segments', () => {
        expect(pathArea('/ Sales /Reports')).toBe('Sales');
    });

    it('falls back for empty paths', () => {
        expect(pathArea(undefined, 'Other')).toBe('Other');
        expect(pathArea('', 'Other')).toBe('Other');
        expect(pathArea('/')).toBe('');
    });
});

describe('parentFolder', () => {
    it('returns the segment before the item name', () => {
        expect(parentFolder('/Sales/Regional Reports/My Report')).toBe('Regional Reports');
    });

    it('returns empty for root-level items and missing paths', () => {
        expect(parentFolder('/My Report')).toBe('');
        expect(parentFolder(undefined)).toBe('');
    });
});

describe('shortName', () => {
    it('prefers the explicit name', () => {
        expect(shortName('My Report', '/Sales/Other Name')).toBe('My Report');
    });

    it('falls back to the last path segment', () => {
        expect(shortName(undefined, '/Sales/Regional Reports/My Report')).toBe('My Report');
    });

    it('falls back to the placeholder when both are missing', () => {
        expect(shortName(undefined, undefined)).toBe('--');
        expect(shortName('', '')).toBe('--');
    });
});
