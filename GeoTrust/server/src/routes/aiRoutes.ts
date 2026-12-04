import { Router } from 'express';
import { chatWithAssistant } from '../controllers/aiController';

const router = Router();

// Public/citizen & officer assistant endpoint (reads optional Bearer JWT inside controller)
router.post('/chat', chatWithAssistant);

export default router;
