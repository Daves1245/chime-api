import { Router } from 'express';
import { getCassandraClient } from '../config/cassandra';
import { types } from 'cassandra-driver';
import { PrismaClient } from '../generated/prisma';

const router = Router();
const prisma = new PrismaClient();

router.get('/', async (req, res) => {
    res.json({ message: 'Messages endpoint' });
});

router.get('/channel/:channelId', async (req, res) => {
    try {
        const { channelId } = req.params;
        const { before, limit = '50' } = req.query;

        if (!channelId) {
            res.status(400);
            res.json({ error: 'Channel ID is required' });
            return;
        }

        // channelId needs to be a valid UUID
        try {
            types.Uuid.fromString(channelId);
        } catch {
            res.status(400);
            res.json({ error: 'Invalid channel ID format' });
            return;
        }

        const client = getCassandraClient();
        let cqlQuery: string;
        let params: any[];

        if (before) {
            // Parse the 'before' timestamp - can be ISO string or Unix timestamp
            let beforeTimestamp: Date;

            if (typeof before === 'string' && isNaN(Number(before))) {
                beforeTimestamp = new Date(before);
            } else {
                beforeTimestamp = new Date(Number(before));
            }

            if (isNaN(beforeTimestamp.getTime())) {
                res.status(400);
                res.json({ error: 'Invalid timestamp format' });
                return;
            }

            cqlQuery = `
                SELECT channel_id, message_id, user_id, content, created_at, edited_at, metadata
                FROM messages
                WHERE channel_id = ? AND message_id < maxTimeuuid(?)
                ORDER BY message_id DESC
                LIMIT ?
            `;
            params = [types.Uuid.fromString(channelId), beforeTimestamp, parseInt(limit as string)];
        } else {
            cqlQuery = `
                SELECT channel_id, message_id, user_id, content, created_at, edited_at, metadata
                FROM messages
                WHERE channel_id = ?
                ORDER BY message_id DESC
                LIMIT ?
            `;
            params = [types.Uuid.fromString(channelId), parseInt(limit as string)];
        }

        const result = await client.execute(cqlQuery, params, { prepare: true });

        let channelName: string | null = null;
        try {
            const channel = await prisma.channels.findUnique({
                where: { id: channelId },
                select: { name: true }
            });
            channelName = channel?.name || null;
        } catch (error) {
            console.error('Error fetching channel name:', error);
        }

        const messages = result.rows.map((row: any) => ({
            channel_id: row.channel_id.toString(),
            channel_name: channelName,
            message_id: row.message_id.toString(),
            user_id: row.user_id.toString(),
            content: row.content,
            created_at: row.created_at,
            edited_at: row.edited_at,
            metadata: row.metadata || {}
        }));

        res.json({
            success: true,
            data: {
                messages,
                count: messages.length,
                hasMore: messages.length === parseInt(limit as string)
            }
        });

    } catch (error) {
        console.error('Error fetching messages:', error);
        res.status(500);
        res.json({
            error: 'Failed to fetch messages',
            details: process.env.NODE_ENV === 'development' ? (error instanceof Error ? error.message : String(error)) : undefined
        });
    }
});


export default router;
