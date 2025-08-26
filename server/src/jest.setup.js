// Jest global setup for the server package (non-test folder)
process.env.NODE_ENV = process.env.NODE_ENV || 'test';
// Do not require the firebaseAdmin module here so tests can override it with jest.mock/doMock.
// The firebaseAdmin file will provide a test-mode mock when required under NODE_ENV=test.
