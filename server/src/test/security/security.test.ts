import { describe, expect, it } from 'vitest';
import request from 'supertest';
import { createApp } from '../../app.js';
import { getTestApp, loginAs, TEST_PASSWORD } from '../helpers.js';

const app = getTestApp();

describe('Security Controls: Rate Limiting, Uploads, Injection & Headers', () => {
  it('enforces Helmet security headers and blocks disallowed CORS origins', async () => {
    const res = await request(app).get('/health');
    expect(res.status).toBe(200);
    expect(res.headers['x-content-type-options']).toBe('nosniff');
    expect(res.headers['x-frame-options']).toBeDefined();

    // Disallowed origin triggers CORS error
    const badCors = await request(app)
      .get('/health')
      .set('Origin', 'https://evil-attacker.example.com');
    expect(badCors.status).toBe(500);
  });

  it('enforces rate limiting on /api/v1/auth/login when enabled', async () => {
    const prev = process.env.ENABLE_RATE_LIMIT_IN_TEST;
    process.env.ENABLE_RATE_LIMIT_IN_TEST = 'true';
    try {
      const rateLimitedApp = createApp();
      let got429 = false;
      for (let i = 0; i < 25; i++) {
        const res = await request(rateLimitedApp)
          .post('/api/v1/auth/login')
          .set('X-Forwarded-For', '198.51.100.77')
          .send({ email: 'aarav.patel@campusly.local', password: TEST_PASSWORD });
        if (res.status === 429) {
          got429 = true;
          break;
        }
      }
      expect(got429).toBe(true);
    } finally {
      if (prev === undefined) {
        delete process.env.ENABLE_RATE_LIMIT_IN_TEST;
      } else {
        process.env.ENABLE_RATE_LIMIT_IN_TEST = prev;
      }
    }
  });

  it('rejects wrong-type and oversized file uploads on notes/peernotes', async () => {
    const student = await loginAs('STUDENT', app);

    // Wrong file type (.exe / application/x-msdownload)
    const wrongTypeRes = await request(app)
      .post('/api/v1/peernotes')
      .set('Authorization', student.authHeader)
      .field('title', 'Malicious binary')
      .field('subject', 'CS')
      .attach('file', Buffer.from('MZ\x90\x00'), {
        filename: 'payload.exe',
        contentType: 'application/x-msdownload',
      });
    expect(wrongTypeRes.status).toBeGreaterThanOrEqual(400);
    expect(wrongTypeRes.status).toBeLessThan(500);

    // Oversized file (> 16MB)
    const bigBuffer = Buffer.alloc(17 * 1024 * 1024, 'a');
    const oversizedRes = await request(app)
      .post('/api/v1/peernotes')
      .set('Authorization', student.authHeader)
      .field('title', 'Huge PDF')
      .field('subject', 'CS')
      .attach('file', bigBuffer, {
        filename: 'huge.pdf',
        contentType: 'application/pdf',
      });
    expect(oversizedRes.status).toBeGreaterThanOrEqual(400);
    expect(oversizedRes.status).toBeLessThan(500);
  });

  it('safely handles SQL injection and XSS payloads in search and text inputs without 500 errors', async () => {
    const student = await loginAs('STUDENT', app);
    const sqli = "' OR '1'='1'; DROP TABLE users; --";
    const xss = '<script>alert("xss")</script>';

    const searchRes = await request(app)
      .get(`/api/v1/dashboard/search?q=${encodeURIComponent(sqli)}`)
      .set('Authorization', student.authHeader);
    expect(searchRes.status).toBe(200);

    const forumSearchRes = await request(app)
      .get(`/api/v1/forum?search=${encodeURIComponent(xss)}`)
      .set('Authorization', student.authHeader);
    expect(forumSearchRes.status).toBe(200);

    const librarySearchRes = await request(app)
      .get(`/api/v1/library/books?search=${encodeURIComponent(sqli)}`)
      .set('Authorization', student.authHeader);
    expect(librarySearchRes.status).toBe(200);
  });
});
