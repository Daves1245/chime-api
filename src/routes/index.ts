import { Router } from 'express';
import userRoutes from './users';
import serverRoutes from './servers';
import channelRoutes from './channels';
import messagesRoutes from './messages';

const router = Router();

router.use('/users', userRoutes);
router.use('/servers', serverRoutes);
router.use('/channels', channelRoutes);
router.use('/messages', messagesRoutes);

export default router;
