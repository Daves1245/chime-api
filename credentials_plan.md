# Credentials Handling in Zero-Entropy Backend

This document explains how the application manages credentials, focusing on security, configuration, and usage across the codebase.

## 1. Configuration File

Credentials are defined in `credentials/credentials.toml`. This file uses the TOML format to structure different sets of credentials for various services.

An example can be found in `credentials/credentials.example.toml`:

```toml
[backend]
admin_api_key = "ZEROENTROPY_API_KEY"

[api_keys]
openai_api_key = "OPENAI_API_KEY"
turbopuffer.api_key = "TURBOPUFFER_API_KEY"

[database]
username = "postgres"
password = "123456"
host = "localhost"
dbname = "zeroentropy"

# ... and so on for other services like S3, Qdrant, etc.
```

## 2. Loading and Parsing

The `zeroentropy/config.py` module is responsible for loading and parsing the `credentials.toml` file.

-   **`tomllib`**: The standard library `tomllib` is used to parse the TOML file.
-   **Pydantic Models**: The configuration is validated and loaded into a set of Pydantic models. The main model is `Credentials`, which contains nested models for each section of the TOML file (e.g., `BackendCredentials`, `DatabaseCredentials`).

```python
# zeroentropy/config.py

import tomllib
from pydantic import BaseModel, SecretStr

# ... Pydantic model definitions ...

class Credentials(BaseModel):
    backend: BackendCredentials
    api_keys: APIKeyCredentials
    models: ModelCredentials
    database: DatabaseCredentials
    s3: S3Credentials | None = None
    testing: TestingCredentials

# The file is opened and its contents are loaded and validated by Pydantic.
with open("./credentials/credentials.toml", "rb") as credentials_file:
    credentials = Credentials.model_validate(tomllib.load(credentials_file))
```

This `credentials` object is then imported and used throughout the application.

## 3. Security Measures

Several security practices are in place:

-   **`.gitignore`**: The `credentials/credentials.toml` file is (or should be) listed in `.gitignore` to prevent committing secrets to version control. The presence of `credentials.example.toml` is a strong indicator of this practice.
-   **`SecretStr`**: Pydantic's `SecretStr` type is used for sensitive values like API keys and passwords. This prevents the secret from being accidentally exposed in logs or tracebacks. The actual value must be retrieved by calling `.get_secret_value()`.

    ```python
    # In zeroentropy/config.py
    class BackendCredentials(BaseModel):
        admin_api_key: SecretStr
    
    # In zeroentropy/auth/auth.py, accessing the secret value
    if api_key == credentials.backend.admin_api_key.get_secret_value():
        return
    ```
-   **Encryption**: The `zeroentropy/auth/auth.py` module includes `encrypt_model` and `decrypt_model` functions. These use AES encryption to secure data. The encryption key is derived from the `admin_api_key`, ensuring that only entities with this key can decrypt the data.

    ```python
    # zeroentropy/auth/auth.py
    def encrypt_model(model: BaseModel) -> str:
        key = hash_string(credentials.backend.admin_api_key.get_secret_value())
        # ... encryption logic ...

    def decrypt_model[T: BaseModel](token: str, model_type: type[T]) -> T:
        key = hash_string(credentials.backend.admin_api_key.get_secret_value())
        # ... decryption logic ...
    ```

## 4. Usage in Code

The loaded `credentials` object is a singleton, imported where needed.

-   **Database Connection**: `zeroentropy/main.py` and `zeroentropy/database/database.py` use `credentials.database` to construct the database connection URL.
-   **External API Clients**: Modules like `zeroentropy/ai/ai.py` (for OpenAI, Anthropic), `zeroentropy/integrations/vectordb/turbopuffer_client.py`, and `zeroentropy/integrations/s3.py` initialize their respective clients using the API keys from `credentials.api_keys` and other relevant sections.
-   **Authentication**: API endpoints are protected using `guard_api_key` or `guard_admin_api_key` from `zeroentropy/auth/auth.py`, which validates the provided bearer token against the stored API keys.

This centralized approach keeps credential management clean, secure, and easy to maintain.

## 5. TypeScript Implementation Guide

Here’s how you could replicate this credential handling system in a TypeScript environment.

### a. Configuration Loading

Instead of a TOML file, you can use a `.json` file (e.g., `credentials.json`) or environment variables (`.env` file).

**Using `.env` and a config loader:**

1.  **Install packages**:
    ```bash
    npm install dotenv zod
    ```

2.  **Create a `credentials.ts` module**: This module will be responsible for loading, parsing, and validating credentials.

    ```typescript
    // src/config/credentials.ts
    import * as dotenv from 'dotenv';
    import { z } from 'zod';

    dotenv.config(); // Loads .env file

    const CredentialsSchema = z.object({
      backend: z.object({
        adminApiKey: z.string(),
      }),
      apiKeys: z.object({
        openaiApiKey: z.string(),
      }),
      database: z.object({
        username: z.string(),
        password: z.string(),
        host: z.string(),
        dbname: z.string(),
      }),
    });

    export type Credentials = z.infer<typeof CredentialsSchema>;

    function loadCredentials(): Credentials {
      try {
        return CredentialsSchema.parse({
          backend: {
            adminApiKey: process.env.ZEROENTROPY_API_KEY,
          },
          apiKeys: {
            openaiApiKey: process.env.OPENAI_API_KEY,
          },
          database: {
            username: process.env.DB_USERNAME,
            password: process.env.DB_PASSWORD,
            host: process.env.DB_HOST,
            dbname: process.env.DB_NAME,
          },
        });
      } catch (error) {
        console.error("Failed to validate credentials:", error);
        process.exit(1);
      }
    }

    export const credentials = loadCredentials();
    ```

### b. Security Measures

-   **`.gitignore`**: Ensure `credentials.json` or `.env` is in your `.gitignore` file.
-   **No `SecretStr` Equivalent**: TypeScript doesn't have a direct equivalent to Pydantic's `SecretStr`. The best practice is to avoid logging the entire credentials object.
-   **Encryption**: Use Node.js's built-in `crypto` module for AES encryption.

    ```typescript
    // src/auth/crypto.ts
    import * as crypto from 'crypto';

    const ADMIN_API_KEY = process.env.ZEROENTROPY_API_KEY || '';

    function hashString(s: string): Buffer {
      return crypto.createHash('sha256').update(s, 'utf-8').digest().slice(0, 16);
    }

    export function encrypt(text: string): string {
      const key = hashString(ADMIN_API_KEY);
      const iv = crypto.randomBytes(16);
      const cipher = crypto.createCipheriv('aes-256-cbc', key, iv);
      let encrypted = cipher.update(text, 'utf8', 'hex');
      encrypted += cipher.final('hex');
      return `${iv.toString('hex')}:${encrypted}`;
    }

    export function decrypt(encryptedText: string): string {
      const key = hashString(ADMIN_API_KEY);
      const parts = encryptedText.split(':');
      const iv = Buffer.from(parts.shift()!, 'hex');
      const encryptedData = Buffer.from(parts.join(':'), 'hex');
      const decipher = crypto.createDecipheriv('aes-256-cbc', key, iv);
      let decrypted = decipher.update(encryptedData, 'hex', 'utf8');
      decrypted += decipher.final('utf8');
      return decrypted;
    }
    ```

### c. Usage in Code

The exported `credentials` object can be imported and used across your TypeScript application, similar to the Python implementation.

```typescript
// Example usage in an Express.js middleware
import { credentials } from '../config/credentials';

function guardAdminApiKey(req, res, next) {
  const authHeader = req.headers.authorization;
  const token = authHeader && authHeader.split(' ')[1]; // Bearer TOKEN

  if (token === credentials.backend.adminApiKey) {
    return next();
  }
  res.status(401).send('API Key Invalid');
}
```

- **TOML Support**: Uses `@iarna/toml` for parsing TOML files
