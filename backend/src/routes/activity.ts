import {
  likeProfile,
  unlikeProfile,
  blockUser,
  unblockUser,
  viewUser,
  getProfileViewers,
  checkLike,
  getLikes,
  getLikedByOthers,
  getMyViews,
  sendMessage,
  getMessages,
  getChats,
} from '../controllers/activityController';
import { Router } from 'express';

const router = Router();

router.post('/:userId/like', likeProfile);
router.get('/:userId/checklike/:likedId', checkLike);
router.delete('/:userId/unlike', unlikeProfile);
router.get('/:userId/likes', getLikes);
router.get('/:userId/likedByOthers', getLikedByOthers);

router.post('/messages', sendMessage);
router.get('/:userId/messages/:chatId', getMessages);
router.get('/:userId/chats', getChats);

router.post('/:userId/block', blockUser);
router.delete('/:userId/unblock', unblockUser);

router.post('/:userId/view', viewUser);
router.get('/:userId/views', getProfileViewers);
router.get('/:userId/getMyViews', getMyViews);

export default router;
