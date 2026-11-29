// Precisa ser importado antes do AppModule: o ambiente é lido na importação dele.
process.env.TRUST_PROXY_HOPS = '1';
process.env.API_PUBLIC_PATH = '/api';
process.env.AUTH_RATE_LIMIT = '3';
