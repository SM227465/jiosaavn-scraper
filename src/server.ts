import express, { type Express, type Request } from 'express'
import cors from 'cors';
import helmet from 'helmet';
import rateLimit, { ipKeyGenerator } from 'express-rate-limit';
import errorHandler from './controllers/error.controller';
import { jioSaavnRouter } from './routes/jiosaavn.routes';

const app: Express = express();

app.set('trust proxy', 'loopback');
app.use(cors());


app.use(
  helmet.contentSecurityPolicy({
    directives: {
      defaultSrc: ["'self'"],
      connectSrc: ["'self'", 'https://ums-be.onrender.com/'],
    },
  })
);

// Render puts Cloudflare in front of this service, so req.ip is a proxy shared by many people.
// Cloudflare overwrites this header, so clients cannot fake it there. It is ignored anywhere else.
export const clientKey = (req: Request) => {
  const visitorIp = process.env.RENDER ? req.get('cf-connecting-ip') : undefined;
  return ipKeyGenerator(visitorIp ?? req.ip ?? 'unknown');
};

const limiter = rateLimit({
  keyGenerator: clientKey,
  max: 900,
  windowMs: 60 * 60 * 1000,
  message: { success: false, message: 'Too many requests. Please try again later.' },
});
app.use('/api', limiter);

app.use(express.json({ limit: '10kb' }));
// app.use(cookieParser());

app.get('/', (req, res) => {
  res.status(200).json({
    success: true,
    messgae: 'Hello from root route',
  });
});

// app.use('/api/docs', swaggerUi.serve, swaggerUi.setup(swaggerSpec));
// app.use('/api/documentation', swaggerUi.serve, swaggerUi.setup(swaggerSpec));
// app.use('/api/v1/auth', authRouter);
// app.use('/api/v1/users', userRouter);

// JioSaavn routes
app.use('/api/jiosaavn', jioSaavnRouter);

app.use((req, res) => {
  res.status(404).json({
    success: false,
    message: `Cannot find ${req.originalUrl} on this server`,
  });
});

// 3. Global error handler
app.use(errorHandler);

export default app;
