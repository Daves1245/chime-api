import express, { Application } from 'express';
import cors from 'cors';
import routes from './routes';
import authRoutes from './routes/auth';
import profileRoutes from './routes/profile';

const app: Application = express();

app.use(cors());
app.use(express.json());

app.use('/api/auth', authRoutes);
app.use('/api/profile', profileRoutes);
app.use('/api', routes);

export default app;
