process.env.E2E_CONTRAST = '1';
process.env.CONTRAST_STRICT = '1';
await import('./check-e2e-smoke.mjs');
