import { Router } from 'express';
import { upload, uploadPhoto, deletePhoto, setProfilePicture } from '../controllers/uploadController';

const router = Router();

// Upload routes
router.post('/:userId/photo', upload.single('photo'), uploadPhoto);
router.delete('/:userId/photo/:photoId', deletePhoto);
router.put('/:userId/photo/:photoId/profile', setProfilePicture);

export default router;
