import { Router } from 'express';
import { authenticate, requireRole } from '../../middleware/auth.middleware.js';
import { validate } from '../../middleware/validate.middleware.js';
import * as controller from './chatbot.controller.js';
import {
  conversationParamsSchema,
  createConversationSchema,
  createFaqSchema,
  faqParamsSchema,
  faqQuerySchema,
  messageFeedbackSchema,
  messageParamsSchema,
  sendMessageSchema,
  updateFaqSchema,
} from './chatbot.validation.js';

const router = Router();

router.use(authenticate);

/**
 * @openapi
 * /chatbot/conversations:
 *   get:
 *     tags: [Chatbot]
 *     summary: List authenticated user's chatbot conversations
 *     responses:
 *       200:
 *         description: Conversation list
 */
router.get('/conversations', controller.listConversations);
router.post(
  '/conversations',
  validate({ body: createConversationSchema }),
  controller.createConversation,
);
router.delete('/conversations', controller.clearAllConversations);
router.get(
  '/conversations/:id',
  validate({ params: conversationParamsSchema }),
  controller.getConversation,
);
router.delete(
  '/conversations/:id',
  validate({ params: conversationParamsSchema }),
  controller.deleteConversation,
);

/**
 * @openapi
 * /chatbot/messages:
 *   post:
 *     tags: [Chatbot]
 *     summary: Send a message to the Campusly AI assistant (grounded in user-scoped campus data & FAQs)
 *     responses:
 *       201:
 *         description: User and assistant messages
 */
router.post('/messages', validate({ body: sendMessageSchema }), controller.sendMessage);

router.post(
  '/messages/:messageId/feedback',
  validate({ params: messageParamsSchema, body: messageFeedbackSchema }),
  controller.submitFeedback,
);

/**
 * @openapi
 * /chatbot/faqs:
 *   get:
 *     tags: [Chatbot]
 *     summary: List campus FAQ entries
 *     responses:
 *       200:
 *         description: FAQ entries
 */
router.get('/faqs', validate({ query: faqQuerySchema }), controller.listFaqs);
router.post(
  '/faqs',
  requireRole('ADMIN'),
  validate({ body: createFaqSchema }),
  controller.createFaq,
);
router.patch(
  '/faqs/:id',
  requireRole('ADMIN'),
  validate({ params: faqParamsSchema, body: updateFaqSchema }),
  controller.updateFaq,
);
router.delete(
  '/faqs/:id',
  requireRole('ADMIN'),
  validate({ params: faqParamsSchema }),
  controller.deleteFaq,
);

export default router;
