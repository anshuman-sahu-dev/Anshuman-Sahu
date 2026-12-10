const request = require('supertest');
const app = require('../src/app');

describe('POST /api/v1/inquiries', () => {
  it('should return 400 Bad Request when required fields are missing', async () => {
    const res = await request(app)
      .post('/api/v1/inquiries')
      .send({});

    expect(res.statusCode).toBe(400);
    expect(res.body).toHaveProperty('success', false);
    expect(res.body).toHaveProperty('errors');
    expect(Array.isArray(res.body.errors)).toBe(true);
  });

  it('should silently drop honeypot submissions with HTTP 200', async () => {
    const res = await request(app)
      .post('/api/v1/inquiries')
      .send({
        inquiryType: 'job',
        name: 'Spam Bot',
        email: 'spambot@example.com',
        company: 'Spam Corp',
        description: 'This is a spam message attempting to abuse the contact form.',
        _gotcha: 'http://spam-link.ru',
      });

    expect(res.statusCode).toBe(200);
    expect(res.body).toHaveProperty('success', true);
    expect(res.body.message).toBe('Inquiry received.');
  });

  it('should allow CORS preflight OPTIONS requests from local dev and Vercel frontend origins', async () => {
    for (const origin of ['http://127.0.0.1:5173', 'https://anshuman-sahu-portfolio.vercel.app']) {
      const res = await request(app)
        .options('/api/v1/inquiries')
        .set('Origin', origin)
        .set('Access-Control-Request-Method', 'POST')
        .set('Access-Control-Request-Headers', 'Content-Type, Accept');

      expect(res.statusCode).toBe(204);
      expect(res.headers['access-control-allow-origin']).toBe(origin);
    }
  });

  it('should return 400 with field details when website URL is invalid', async () => {
    const res = await request(app)
      .post('/api/v1/inquiries')
      .send({
        inquiryType: 'job',
        name: 'Test User',
        email: 'test@example.com',
        company: 'Test Corp',
        website: 'not-a-valid-url',
        description: 'This is a valid inquiry description with more than thirty characters.',
      });

    expect(res.statusCode).toBe(400);
    expect(res.body).toHaveProperty('success', false);
    expect(res.body.errors).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ field: 'website' }),
      ])
    );
  });
});
