# Cassandra Database Guide for Chime API

This guide explains how to connect to and use the Cassandra database in the Chime API project.

## Overview

The Chime API uses Cassandra for storing message data, leveraging its excellent performance for time-series data and high write throughput. The project is configured to use a Cassandra cluster with replication for high availability.

## Database Setup

### Docker Configuration

The Cassandra database runs in Docker using the configuration in `cassandra/docker-compose.yml`:

```yaml
# Single node setup for development
services:
  cassandra:
    image: cassandra:latest
    container_name: chime-cassandra
    ports:
      - "9042:9042"  # CQL port
      - "7000:7000"  # Inter-node communication
    environment:
      - CASSANDRA_CLUSTER_NAME=chime_cluster
      - CASSANDRA_DC=datacenter1
      - CASSANDRA_RACK=rack1
```

### Starting Cassandra

```bash
# Start Cassandra container
cd cassandra
docker-compose up -d

# Check if Cassandra is ready
docker logs chime-cassandra
```

## Database Schema

### Keyspace

The project uses the `chime` keyspace with SimpleStrategy replication:

```cql
CREATE KEYSPACE IF NOT EXISTS chime
WITH replication = {
    'class': 'SimpleStrategy',
    'replication_factor': 3
};
```

### Tables

#### Messages Table

The main table for storing chat messages:

```cql
CREATE TABLE IF NOT EXISTS messages (
  channel_id UUID,        -- Partition key: groups messages by channel
  message_id TIMEUUID,    -- Clustering key: orders messages by time
  user_id UUID,           -- Reference to user in PostgreSQL
  content TEXT,           -- Message content
  created_at TIMESTAMP,   -- When message was created
  edited_at TIMESTAMP,    -- When message was last edited (nullable)
  metadata MAP<TEXT, TEXT>, -- Additional message metadata
  PRIMARY KEY (channel_id, message_id)
) WITH CLUSTERING ORDER BY (message_id DESC);
```

**Key Design Decisions:**
- **Partition Key**: `channel_id` ensures all messages for a channel are stored together
- **Clustering Key**: `message_id` (TIMEUUID) provides natural time ordering
- **Descending Order**: Most recent messages first for efficient pagination

## Connection Configuration

### Application Configuration

The Cassandra client is configured in `src/config/cassandra.ts`:

```typescript
const cassandraConfig = {
    contactPoints: [
        'localhost:9042',  // cassandra-1
        'localhost:9043',  // cassandra-2  
        'localhost:9044'   // cassandra-3
    ],
    localDataCenter: 'datacenter1',
    keyspace: 'chime',
    consistency: 'QUORUM', // Ensures consistency with replication factor 3
    socketOptions: {
        connectTimeout: 30000,
        readTimeout: 30000
    },
    pooling: {
        maxRequestsPerConnection: 32768
    }
};
```

### Connection Functions

```typescript
// Get singleton client instance
const client = getCassandraClient();

// Connect to cluster
await connectToCassandra();

// Disconnect when shutting down
await disconnectFromCassandra();
```

## Usage Examples

### Basic Operations

#### Insert a Message

```typescript
import { getCassandraClient } from '../config/cassandra';

const client = getCassandraClient();

const query = `
    INSERT INTO messages (channel_id, message_id, user_id, content, created_at, metadata)
    VALUES (?, now(), ?, ?, toTimestamp(now()), ?)
`;

await client.execute(query, [
    channelId,      // UUID
    userId,         // UUID  
    messageContent, // string
    { type: 'text' } // metadata map
]);
```

#### Retrieve Messages for a Channel

```typescript
const query = `
    SELECT * FROM messages 
    WHERE channel_id = ? 
    ORDER BY message_id DESC 
    LIMIT ?
`;

const result = await client.execute(query, [channelId, 50]);
const messages = result.rows;
```

#### Paginated Message Retrieval

```typescript
// First page
const query = `
    SELECT * FROM messages 
    WHERE channel_id = ? 
    ORDER BY message_id DESC 
    LIMIT ?
`;

let result = await client.execute(query, [channelId, 20]);

// Subsequent pages using paging state
const options = {
    pageState: result.pageState,
    fetchSize: 20
};

result = await client.execute(query, [channelId], options);
```

#### Update a Message

```typescript
const query = `
    UPDATE messages 
    SET content = ?, edited_at = toTimestamp(now())
    WHERE channel_id = ? AND message_id = ?
`;

await client.execute(query, [newContent, channelId, messageId]);
```

#### Delete a Message

```typescript
const query = `
    DELETE FROM messages 
    WHERE channel_id = ? AND message_id = ?
`;

await client.execute(query, [channelId, messageId]);
```

### Advanced Queries

#### Messages in Time Range

```typescript
const query = `
    SELECT * FROM messages 
    WHERE channel_id = ? 
    AND message_id >= minTimeuuid(?) 
    AND message_id <= maxTimeuuid(?)
    ORDER BY message_id DESC
`;

await client.execute(query, [channelId, startTime, endTime]);
```

#### Batch Operations

```typescript
const queries = [
    {
        query: 'INSERT INTO messages (channel_id, message_id, user_id, content, created_at) VALUES (?, now(), ?, ?, toTimestamp(now()))',
        params: [channelId, userId1, content1]
    },
    {
        query: 'INSERT INTO messages (channel_id, message_id, user_id, content, created_at) VALUES (?, now(), ?, ?, toTimestamp(now()))',
        params: [channelId, userId2, content2]
    }
];

await client.batch(queries);
```

## Best Practices

### Performance

1. **Partition Size**: Keep partitions under 100MB (roughly 100,000 messages per channel)
2. **Batch Size**: Limit batches to 5KB or fewer statements
3. **Prepared Statements**: Use prepared statements for repeated queries
4. **Consistency Levels**: Use LOCAL_QUORUM for better performance in multi-DC setups

### Data Modeling

1. **Denormalization**: Store user display names in messages to avoid joins
2. **Time-based Partitioning**: Consider partitioning by (channel_id, date) for very active channels
3. **Metadata**: Use the metadata map for extensible message properties

### Error Handling

```typescript
try {
    await client.execute(query, params);
} catch (error) {
    if (error.code === 0x1000) { // Unavailable
        // Handle cluster unavailability
    } else if (error.code === 0x2000) { // Timeout
        // Handle timeout
    }
    throw error;
}
```

## Development Workflow

### Local Development

1. Start Cassandra: `cd cassandra && docker-compose up -d`
2. Wait for cluster to be ready (check logs)
3. Run schema initialization scripts
4. Start your application

### Testing

The project uses PostgreSQL for relational data in tests, but you can test Cassandra operations:

```typescript
// In test setup
beforeAll(async () => {
    await connectToCassandra();
});

afterAll(async () => {
    await disconnectFromCassandra();
});
```

### Schema Migrations

For schema changes:

1. Create new `.cql` files in `messages/init-scripts/`
2. Apply manually via `cqlsh` or application startup
3. Consider backward compatibility for rolling deployments

## Monitoring and Maintenance

### Health Checks

```bash
# Check cluster status
docker exec chime-cassandra nodetool status

# Check keyspace info
docker exec chime-cassandra cqlsh -e "DESCRIBE KEYSPACE chime;"
```

### Common Operations

```bash
# Access CQL shell
docker exec -it chime-cassandra cqlsh

# View table schema
cqlsh> DESCRIBE TABLE chime.messages;

# Check table statistics
cqlsh> SELECT COUNT(*) FROM chime.messages;
```

## Troubleshooting

### Connection Issues

1. **Port conflicts**: Ensure ports 9042, 7000 are available
2. **Container startup**: Check `docker logs chime-cassandra`
3. **Network issues**: Verify Docker network configuration

### Performance Issues

1. **Large partitions**: Monitor partition sizes with `nodetool cfstats`
2. **Read timeouts**: Increase `readTimeout` in client config
3. **Write timeouts**: Check cluster health and disk space

### Data Consistency

1. **Read repairs**: Use `nodetool repair` for data consistency
2. **Consistency levels**: Adjust based on availability vs consistency needs
3. **Monitoring**: Use `nodetool tpstats` to monitor thread pools
