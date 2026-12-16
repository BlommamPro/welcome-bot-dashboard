import type { Client } from 'discord.js';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import session from 'express-session';
import passport from 'passport';
import { Strategy as DiscordStrategy } from 'passport-discord';
import { guildRouter } from './routes/guilds.ts';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export function startDashboard(client: Client) {
  for (const key of ['SESSION_SECRET', 'CLIENT_SECRET', 'CALLBACK_URL']) {
    if (!process.env[key]) throw new Error('Falta ' + key);
  }
  const app = express();
  app.locals.botIcon = client.user!.displayAvatarURL({ extension: 'png', size: 64, forceStatic: true });

  app.set('trust proxy', 1);

  passport.serializeUser((user: any, done) => done(null, user));
  passport.deserializeUser((obj: any, done) => done(null, obj));

  passport.use(new DiscordStrategy({
    clientID: process.env.CLIENT_ID!,
    clientSecret: process.env.CLIENT_SECRET!,
    callbackURL: process.env.CALLBACK_URL!,
    authorizationURL: 'https://discord.com/oauth2/authorize',
    tokenURL: 'https://discord.com/api/oauth2/token',
    state: true,
    scope: ['identify', 'guilds'],
  }, (_accessToken: string, _refreshToken: string, profile: Express.User, done: (err: null, user: Express.User) => void) => done(null, profile)));


  app.set('view engine', 'ejs');
  app.set('views', path.join(__dirname, 'views'));

  app.use(session({
    secret: process.env.SESSION_SECRET!,
    resave: false,
    saveUninitialized: false,
    cookie: {
      httpOnly: true,
      sameSite: 'lax',
      secure: process.env.CALLBACK_URL!.startsWith('https://'),
      maxAge: 7 * 24 * 60 * 60 * 1000,
    },
  }));
  app.use(passport.initialize());
  app.use(passport.session());
  app.use(express.urlencoded({ extended: true }));
  app.use(express.json());

  app.use('/uploads', express.static(path.resolve(__dirname, '../../../uploads')));
  app.get('/fonts/:font', (req, res) => {
    const font = req.params.font;
    if (!['Inter_18pt-Bold.ttf', 'Montserrat-Bold.ttf', 'Roboto-Bold.ttf', 'RobotoMono-Bold.ttf'].includes(font)) {
      return res.sendStatus(404);
    }
    res.sendFile(path.resolve(__dirname, '../../../fonts', font));
  });
  app.use('/static', express.static(path.join(__dirname, 'public')));

  function ensureAuth(req: any, res: any, next: any) {
    if (req.isAuthenticated()) return next();
    res.redirect('/auth/discord');
  }

  app.get('/', (req: any, res) => {
    if (req.isAuthenticated()) return res.redirect('/guilds');
    res.render('index');
  });

  app.get('/auth/discord', passport.authenticate('discord'));

  app.get('/auth/discord/callback',
    passport.authenticate('discord', { failureRedirect: '/' }),
    (_req, res) => res.redirect('/guilds')
  );

  app.get('/logout', (req: any, res) => {
    req.logout(() => {
      req.session.destroy(() => {
        res.clearCookie('connect.sid');
        res.redirect('/');
      });
    });
  });

  app.use('/guilds', ensureAuth, guildRouter(client));

  const PORT = Number(process.env.PORT ?? 3000);
  return app.listen(PORT, '0.0.0.0', () => console.log('Panel en puerto', PORT));
}
