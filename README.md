# Claude Context - MCP Server with Qdrant

A powerful MCP (Model Context Protocol) server for indexing and searching codebases using Qdrant vector database.

## Features

- 🚀 **Local Development**: Run entirely locally with Docker Compose
- 🔍 **Semantic Code Search**: Find relevant code using natural language queries
- 📚 **Multiple Language Support**: TypeScript, JavaScript, Python, Java, C++, Go, Rust, and more
- 🧠 **Local Embeddings**: Use Ollama for local text embeddings (no cloud API required)
- 🐳 **Docker Setup**: Easy local environment with Qdrant and Ollama

## Quick Start

### 1. Setup Docker Services

Start Qdrant and Ollama services:

```bash
# Using the provided docker-compose
docker-compose -f docker-compose.qdrant.yml up -d

# Or start services individually
docker run -p 6333:6333 qdrant/qdrant:latest
docker run -p 11434:11434 ollama/ollama:latest
```

### 2. Pull Ollama Model

```bash
# Pull a suitable embedding model
docker exec -it <ollama-container-id> ollama pull nomic-embed-text
```

### 3. Environment Configuration

Create a `.env` file:

```env
# Qdrant Configuration
QDRANT_URL=http://localhost:6333
QDRANT_API_KEY=

# Embedding Configuration (using Ollama)
EMBEDDING_MODEL=ollama/nomic-embed-text
EMBEDDING_PROVIDER=ollama
OLLAMA_BASE_URL=http://localhost:11434

# Optional: OpenAI (if you prefer cloud embeddings)
# OPENAI_API_KEY=your-openai-api-key
# OPENAI_BASE_URL=https://api.openai.com/v1
# EMBEDDING_MODEL=text-embedding-3-small

# MCP Server Configuration
LOG_LEVEL=info
```

### 4. Install Dependencies

```bash
# Install all workspace dependencies
pnpm install

# Build the project
pnpm run build
```

### 5. Run as MCP Server

```bash
# Run the MCP server
node packages/mcp/dist/index.js
```

## MCP Server Configuration

### Claude Desktop Integration

Add this to your Claude Desktop configuration (`~claude-desktop/claude_desktop_config.json`):

```json
{
  "mcpServers": {
    "claude-context": {
      "command": "node",
      "args": ["/path/to/context-please-local/packages/mcp/dist/index.js"],
      "cwd": "/path/to/context-please-local",
      "env": {
        "QDRANT_URL": "http://localhost:6333",
        "EMBEDDING_MODEL": "ollama/nomic-embed-text",
        "EMBEDDING_PROVIDER": "ollama",
        "OLLAMA_BASE_URL": "http://localhost:11434"
      }
    }
  }
}
```

### Available MCP Tools

The server provides these MCP tools:

- **`index_codebase`**: Index a codebase for semantic search
- **`semantic_search`**: Search indexed code using natural language
- **`list_collections`**: List all indexed collections
- **`clear_index`**: Clear an existing index
- **`health_check`**: Check server and database status

## Usage Examples

### Indexing a Codebase

```typescript
// Index your entire project
await index_codebase({
  path: "/path/to/your/project",
  collection_name: "my-project",
  options: {
    supported_extensions: [".ts", ".js", ".py", ".java"],
    chunk_size: 1000,
    chunk_overlap: 200
  }
});
```

### Semantic Search

```typescript
// Search for specific functionality
const results = await semantic_search({
  query: "database connection handling",
  collection_name: "my-project",
  top_k: 5,
  threshold: 0.7
});
```

## Development

### Project Structure

```
context-please-local/
├── packages/
│   ├── core/           # Core indexing and search engine
│   ├── mcp/           # MCP server implementation
│   └── chrome-extension/  # Browser extension
├── examples/
│   └── basic-usage/   # Usage examples
├── docker-compose.qdrant.yml  # Docker setup
└── .env.example       # Environment template
```

### Building from Source

```bash
# Clone the repository
git clone <repository-url>
cd context-please-local

# Install dependencies
pnpm install

# Build all packages
pnpm run build

# Run in development mode
pnpm run dev
```

### Local Testing

```bash
# Test the basic usage example
node examples/basic-usage/dist/index.js

# Test MCP server directly
node packages/mcp/dist/index.js
```

## Configuration Options

### Qdrant Settings

- `QDRANT_URL`: Qdrant server URL (default: `http://localhost:6333`)
- `QDRANT_API_KEY`: Optional API key for authenticated Qdrant instances

### Embedding Settings

- `EMBEDDING_PROVIDER`: `ollama` or `openai` (default: `ollama`)
- `EMBEDDING_MODEL`: Model name (e.g., `ollama/nomic-embed-text`, `text-embedding-3-small`)
- `OLLAMA_BASE_URL`: Ollama server URL (default: `http://localhost:11434`)
- `OPENAI_API_KEY`: OpenAI API key (if using OpenAI embeddings)

### Code Splitting

- `SPLITTER_TYPE`: `ast` or `langchain` (default: `ast`)
- `CHUNK_SIZE`: Maximum chunk size in tokens (default: 1000)
- `CHUNK_OVERLAY`: Chunk overlap in tokens (default: 200)

## Troubleshooting

### Common Issues

1. **Qdrant Connection Failed**
   - Ensure Qdrant is running: `docker-compose -f docker-compose.qdrant.yml up -d`
   - Check Qdrant URL in your `.env` file

2. **Ollama Connection Failed**
   - Ensure Ollama is running: `docker run -p 11434:11434 ollama/ollama:latest`
   - Pull the embedding model: `ollama pull nomic-embed-text`

3. **Build Errors**
   - Run `pnpm install` to ensure all dependencies are installed
   - Clear node_modules and reinstall if needed

4. **Memory Issues**
   - Reduce `CHUNK_SIZE` in configuration
   - Limit the number of files indexed at once

### Debug Mode

Enable debug logging by setting `LOG_LEVEL=debug` in your environment variables.

## License

MIT License - see LICENSE file for details.

## Contributing

1. Fork the repository
2. Create a feature branch
3. Make your changes
4. Add tests if applicable
5. Submit a pull request

## Support

For issues and questions:
- Check the troubleshooting section above
- Open an issue on GitHub
- Review the example code in the `examples/` directory