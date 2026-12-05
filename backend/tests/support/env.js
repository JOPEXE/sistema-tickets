// Se ejecuta antes de cada archivo de prueba: apunta la app a la base de pruebas y fija el secreto JWT.
if (process.env.TEST_DATABASE_URL) process.env.DATABASE_URL = process.env.TEST_DATABASE_URL;
process.env.JWT_SECRET = 'secreto-solo-para-pruebas';
