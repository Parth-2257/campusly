import { Router } from 'express';
import { authenticate } from '../../middleware/auth.middleware.js';
import { validate } from '../../middleware/validate.middleware.js';
import { CHAT_ATTACHMENT_POLICY, createSingleUploadMiddleware } from '../../utils/storage.util.js';
import * as controller from './chat.controller.js';
import {
  addMembersSchema,
  attachmentParamsSchema,
  conversationIdParamsSchema,
  courseIdParamsSchema,
  createDirectSchema,
  createGroupSchema,
  deleteMessageQuerySchema,
  listMessagesQuerySchema,
  memberParamsSchema,
  messageIdParamsSchema,
  renameConversationSchema,
  searchUsersQuerySchema,
  sendAttachmentBodySchema,
  sendMessageSchema,
  toggleMuteSchema,
} from './chat.validation.js';

const router = Router();
const uploadAttachment = createSingleUploadMiddleware('file', CHAT_ATTACHMENT_POLICY);

router.use(authenticate);

/**
 * @openapi
 * /chat/users:
 *   get:
 *     tags: [Chat]
 *     summary: Search active campus users to start a direct or group chat
 *     responses:
 *       200:
 *         description: Matching users with online presence status
 */
router.get('/users', validate({ query: searchUsersQuerySchema }), controller.searchUsers);

/**
 * @openapi
 * /chat/conversations:
 *   get:
 *     tags: [Chat]
 *     summary: List all conversations for the current user (DMs, groups, and enrolled course chats)
 *     responses:
 *       200:
 *         description: Conversation list with unread counts and online member status
 */
router.get('/conversations', controller.listConversations);

/**
 * @openapi
 * /chat/conversations/direct:
 *   post:
 *     tags: [Chat]
 *     summary: Create or open a 1-to-1 direct conversation with another user
 *     responses:
 *       201:
 *         description: Direct conversation summary
 */
router.post(
  '/conversations/direct',
  validate({ body: createDirectSchema }),
  controller.createDirect,
);

/**
 * @openapi
 * /chat/conversations/group:
 *   post:
 *     tags: [Chat]
 *     summary: Create a custom group conversation
 *     responses:
 *       201:
 *         description: Group conversation summary
 */
router.post('/conversations/group', validate({ body: createGroupSchema }), controller.createGroup);

/**
 * @openapi
 * /chat/conversations/course/{courseId}:
 *   post:
 *     tags: [Chat]
 *     summary: Create or sync a course-based group chat for enrolled students and teacher
 *     responses:
 *       200:
 *         description: Course conversation summary
 */
router.post(
  '/conversations/course/:courseId',
  validate({ params: courseIdParamsSchema }),
  controller.ensureCourseChat,
);

/**
 * @openapi
 * /chat/conversations/{id}:
 *   patch:
 *     tags: [Chat]
 *     summary: Rename a group or course conversation (admin only)
 *     responses:
 *       200:
 *         description: Renamed conversation
 */
router.patch(
  '/conversations/:id',
  validate({ params: conversationIdParamsSchema, body: renameConversationSchema }),
  controller.rename,
);

/**
 * @openapi
 * /chat/conversations/{id}/members:
 *   post:
 *     tags: [Chat]
 *     summary: Add members to a group conversation (group admin only)
 *     responses:
 *       200:
 *         description: Updated conversation
 */
router.post(
  '/conversations/:id/members',
  validate({ params: conversationIdParamsSchema, body: addMembersSchema }),
  controller.addMembers,
);

/**
 * @openapi
 * /chat/conversations/{id}/members/{userId}:
 *   delete:
 *     tags: [Chat]
 *     summary: Remove a member from a group conversation (group admin or self)
 *     responses:
 *       200:
 *         description: Member removed
 */
router.delete(
  '/conversations/:id/members/:userId',
  validate({ params: memberParamsSchema }),
  controller.removeMember,
);

/**
 * @openapi
 * /chat/conversations/{id}/leave:
 *   post:
 *     tags: [Chat]
 *     summary: Leave a custom group conversation
 *     responses:
 *       200:
 *         description: Left group conversation
 */
router.post(
  '/conversations/:id/leave',
  validate({ params: conversationIdParamsSchema }),
  controller.leaveGroup,
);

/**
 * @openapi
 * /chat/conversations/{id}/mute:
 *   patch:
 *     tags: [Chat]
 *     summary: Mute or unmute notifications for a conversation
 *     responses:
 *       200:
 *         description: Updated mute state
 */
router.patch(
  '/conversations/:id/mute',
  validate({ params: conversationIdParamsSchema, body: toggleMuteSchema }),
  controller.toggleMute,
);

/**
 * @openapi
 * /chat/conversations/{id}/messages:
 *   get:
 *     tags: [Chat]
 *     summary: List paginated message history (cursor-based) with optional search
 *     responses:
 *       200:
 *         description: Paginated messages
 */
router.get(
  '/conversations/:id/messages',
  validate({ params: conversationIdParamsSchema, query: listMessagesQuerySchema }),
  controller.listMessages,
);

/**
 * @openapi
 * /chat/conversations/{id}/messages:
 *   post:
 *     tags: [Chat]
 *     summary: Send a text message in a conversation
 *     responses:
 *       201:
 *         description: Created message
 */
router.post(
  '/conversations/:id/messages',
  validate({ params: conversationIdParamsSchema, body: sendMessageSchema }),
  controller.sendMessage,
);

/**
 * @openapi
 * /chat/conversations/{id}/attachments:
 *   post:
 *     tags: [Chat]
 *     summary: Upload and send a file or image attachment in a conversation
 *     responses:
 *       201:
 *         description: Created attachment message
 */
router.post(
  '/conversations/:id/attachments',
  validate({ params: conversationIdParamsSchema }),
  uploadAttachment,
  validate({ body: sendAttachmentBodySchema }),
  controller.sendAttachment,
);

/**
 * @openapi
 * /chat/conversations/{id}/attachments/{messageId}:
 *   get:
 *     tags: [Chat]
 *     summary: Download or preview a chat attachment (members only)
 *     responses:
 *       200:
 *         description: File stream
 */
router.get(
  '/conversations/:id/attachments/:messageId',
  validate({ params: attachmentParamsSchema }),
  controller.getAttachment,
);

/**
 * @openapi
 * /chat/conversations/{id}/read:
 *   post:
 *     tags: [Chat]
 *     summary: Mark a conversation as read for the current user
 *     responses:
 *       200:
 *         description: Read receipt timestamp
 */
router.post(
  '/conversations/:id/read',
  validate({ params: conversationIdParamsSchema }),
  controller.markRead,
);

/**
 * @openapi
 * /chat/messages/{messageId}:
 *   delete:
 *     tags: [Chat]
 *     summary: Delete a message for self or for everyone (sender only)
 *     responses:
 *       200:
 *         description: Message deleted
 */
router.delete(
  '/messages/:messageId',
  validate({ params: messageIdParamsSchema, query: deleteMessageQuerySchema }),
  controller.deleteMessage,
);

export default router;
