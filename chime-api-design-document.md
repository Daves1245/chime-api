# Chime API Design Document

## Overview

Chime is a Discord-like chat application API built with Node.js, Express, TypeScript, and PostgreSQL. The system is designed to handle real-time messaging with plans to integrate Cassandra for high-performance message storage and retrieval.

## Current Architecture

### Technology Stack
- **Backend**: Node.js with Express and TypeScript
- **Database**: PostgreSQL (primary), Cassandra (planned for messages)
- **Testing**: Jest with Supertest
- **Containerization**: Docker support

### Core Data Models

#### User
```typescript
interface User {
    id: string;           // UUID primary key
    username: string;     // Unique username
    display_name?: string; // Optional display name
    avatar_url?: string;  // Optional avatar URL
}
```

#### Server
```typescript
interface Server {
    id: string;          // UUID primary key
    name: string;        // Server name
    ip: string;          // Server IP address
    port: number;        // Server port (1-65535)
    users: string[];     // Array of user IDs
    channels: string[];  // Array of channel IDs
}
```

#### Channel
```typescript
interface Channel {
    id: string;          // UUID primary key
    name: string;        // Channel name
    server_id: string;   // Foreign key to server
}
```

## Current API Endpoints

### Users (`/api/users`)
- `GET /` - List all users
- `GET /:id` - Get user by ID
- `POST /` - Create new user
- `PUT /:id` - Update user
- `DELETE /:id` - Delete user

### Servers (`/api/servers`)
- `GET /` - List all servers
- `GET /:id` - Get server by ID
- `POST /` - Create new server
- `PUT /:id` - Update server
- `DELETE /:id` - Delete server

### Channels (`/api/channels`)
- `GET /` - List all channels
- `GET /server/:serverId` - Get channels by server
- `GET /:id` - Get channel by ID
- `POST /` - Create new channel
- `PUT /:id` - Update channel
- `DELETE /:id` - Delete channel

## Current PostgreSQL Schema

Based on the API routes and types, the current schema includes:

```sql
-- Users table
CREATE TABLE users (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    username VARCHAR(255) UNIQUE NOT NULL,
    display_name VARCHAR(255),
    avatar_url TEXT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Servers table
CREATE TABLE servers (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name VARCHAR(255) NOT NULL,
    ip INET NOT NULL,
    port INTEGER NOT NULL CHECK (port > 0 AND port < 65536),
    users TEXT[] DEFAULT '{}',
    channels TEXT[] DEFAULT '{}',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Channels table
CREATE TABLE channels (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name VARCHAR(255) NOT NULL,
    server_id UUID NOT NULL REFERENCES servers(id) ON DELETE CASCADE,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);
```

## Planned Cassandra Integration for Messages

### Message Data Model
```typescript
interface Message {
    id: string;              // UUID
    channel_id: string;      // Channel identifier
    user_id: string;         // User who sent the message
    content: string;         // Message content
    timestamp: Date;         // When message was sent
    edited_at?: Date;        // When message was last edited
    reply_to?: string;       // ID of message being replied to
    attachments?: string[];  // URLs of attached files
}
```

### Cassandra Schema Design

```cql
-- Messages table optimized for channel-based queries
CREATE TABLE messages_by_channel (
    channel_id UUID,
    timestamp TIMESTAMP,
    message_id UUID,
    user_id UUID,
    content TEXT,
    edited_at TIMESTAMP,
    reply_to UUID,
    attachments LIST<TEXT>,
    PRIMARY KEY (channel_id, timestamp, message_id)
) WITH CLUSTERING ORDER BY (timestamp DESC, message_id ASC);

-- Messages table optimized for user-based queries
CREATE TABLE messages_by_user (
    user_id UUID,
    timestamp TIMESTAMP,
    message_id UUID,
    channel_id UUID,
    content TEXT,
    edited_at TIMESTAMP,
    reply_to UUID,
    attachments LIST<TEXT>,
    PRIMARY KEY (user_id, timestamp, message_id)
) WITH CLUSTERING ORDER BY (timestamp DESC, message_id ASC);

-- Message lookup by ID
CREATE TABLE messages_by_id (
    message_id UUID PRIMARY KEY,
    channel_id UUID,
    user_id UUID,
    content TEXT,
    timestamp TIMESTAMP,
    edited_at TIMESTAMP,
    reply_to UUID,
    attachments LIST<TEXT>
);
```

### Cassandra Read/Write Patterns

#### Writing Messages
1. **Single Write Operation**: Insert into all three tables atomically using batch statements
2. **Consistency Level**: Use QUORUM for writes to ensure data durability
3. **TTL**: Optional TTL for message retention policies

```typescript
async function createMessage(message: Message): Promise<void> {
    const batch = [
        {
            query: 'INSERT INTO messages_by_channel (channel_id, timestamp, message_id, user_id, content, edited_at, reply_to, attachments) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
            params: [message.channel_id, message.timestamp, message.id, message.user_id, message.content, message.edited_at, message.reply_to, message.attachments]
        },
        {
            query: 'INSERT INTO messages_by_user (user_id, timestamp, message_id, channel_id, content, edited_at, reply_to, attachments) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
            params: [message.user_id, message.timestamp, message.id, message.channel_id, message.content, message.edited_at, message.reply_to, message.attachments]
        },
        {
            query: 'INSERT INTO messages_by_id (message_id, channel_id, user_id, content, timestamp, edited_at, reply_to, attachments) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
            params: [message.id, message.channel_id, message.user_id, message.content, message.timestamp, message.edited_at, message.reply_to, message.attachments]
        }
    ];
    
    await cassandraClient.batch(batch, { prepare: true });
}
```

#### Reading Messages
1. **Channel History**: Query `messages_by_channel` with pagination
2. **User History**: Query `messages_by_user` for user's message history
3. **Message Lookup**: Query `messages_by_id` for specific message details

```typescript
async function getChannelMessages(channelId: string, limit: number = 50, before?: Date): Promise<Message[]> {
    let query = 'SELECT * FROM messages_by_channel WHERE channel_id = ?';
    const params = [channelId];
    
    if (before) {
        query += ' AND timestamp < ?';
        params.push(before);
    }
    
    query += ' LIMIT ?';
    params.push(limit);
    
    const result = await cassandraClient.execute(query, params, { prepare: true });
    return result.rows.map(row => mapRowToMessage(row));
}
```

## Planned API Extensions

### Messages (`/api/messages`)
- `GET /channel/:channelId` - Get messages for a channel (with pagination)
- `GET /:id` - Get specific message
- `POST /` - Send new message
- `PUT /:id` - Edit message
- `DELETE /:id` - Delete message

### Real-time Features
- WebSocket integration for live message updates
- Typing indicators
- Online presence status

## Implementation Plan

### Phase 1: Message API Foundation
1. Add Message type definition
2. Create message routes and controllers
3. Implement PostgreSQL message storage (temporary)
4. Add message-related tests

### Phase 2: Cassandra Integration
1. Set up Cassandra cluster configuration
2. Create Cassandra schemas
3. Implement Cassandra client and connection pooling
4. Create message service layer with dual-write capability
5. Migrate existing messages from PostgreSQL to Cassandra

### Phase 3: Performance Optimization
1. Implement read-through caching with Redis
2. Add message pagination and filtering
3. Optimize query patterns based on usage analytics
4. Implement message search functionality

### Phase 4: Real-time Features
1. Integrate WebSocket support (Socket.io)
2. Implement real-time message broadcasting
3. Add typing indicators and presence
4. Implement message reactions and threads

### Phase 5: Advanced Features
1. File upload and attachment handling
2. Message encryption for private channels
3. Message retention policies
4. Analytics and monitoring

## Database Migration Strategy

### Dual-Write Approach
1. Continue writing to PostgreSQL for compatibility
2. Simultaneously write to Cassandra
3. Gradually migrate read operations to Cassandra
4. Phase out PostgreSQL for message storage

### Data Consistency
- Use application-level transactions for dual writes
- Implement reconciliation jobs for data consistency
- Monitor and alert on write failures

## Performance Considerations

### Cassandra Benefits
- **Horizontal Scaling**: Linear scalability for message volume
- **High Availability**: Multi-datacenter replication
- **Write Performance**: Optimized for high write throughput
- **Time-Series Data**: Natural fit for message chronology

### Query Optimization
- Partition by channel_id for even data distribution
- Use clustering columns for efficient range queries
- Implement proper pagination with token-based cursors
- Cache frequently accessed data in Redis

## Security Considerations

- Input validation and sanitization for all message content
- Rate limiting for message creation
- Authentication and authorization for channel access
- Audit logging for message modifications and deletions
- Optional end-to-end encryption for sensitive channels