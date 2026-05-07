import swaggerJsdoc from 'swagger-jsdoc';
import swaggerUi from 'swagger-ui-express';
import { Express } from 'express';

const options = {
  definition: {
    openapi: '3.0.0', // стандарт OpenAPI 3
    info: {
      title: 'Matcha API',
      version: '1.0.0',
      description: 'Документация для фронта приложения Matcha',
    },
    servers: [
      {
        url: 'http://localhost:3001',
      },
    ],
  },
  apis: ['backend/src/routes/*.ts', 'backend/src/controllers/*.ts'], // где искать комментарии
};

const specs = swaggerJsdoc(options);

export default function setupSwagger(app: Express) {
  app.use('/api-docs', swaggerUi.serve, swaggerUi.setup(specs));
}
