import { QdrantClient } from '@qdrant/qdrant-js';
import {
    VectorDocument,
    SearchOptions,
    VectorSearchResult,
    VectorDatabase,
    HybridSearchRequest,
    HybridSearchOptions,
    HybridSearchResult,
} from './types';

export interface QdrantConfig {
    url?: string;
    apiKey?: string;
    host?: string;
    port?: number;
    https?: boolean;
}

export class QdrantVectorDatabase implements VectorDatabase {
    protected config: QdrantConfig;
    private client: QdrantClient | null = null;
    protected initializationPromise: Promise<void>;

    constructor(config: QdrantConfig) {
        this.config = config;
        this.initializationPromise = this.initialize();
    }

    private async initialize(): Promise<void> {
        const resolvedConfig = await this.resolveConfig();
        await this.initializeClient(resolvedConfig);
    }

    private async initializeClient(config: QdrantConfig): Promise<void> {
        console.log('🔌 Connecting to Qdrant at: ', config.url || `${config.host}:${config.port}`);
        this.client = new QdrantClient(config);
    }

    /**
     * Resolve config from environment variables or provided config
     */
    protected async resolveConfig(): Promise<QdrantConfig> {
        let finalConfig = { ...this.config };

        // Default to localhost:6333 if no URL is provided
        if (!finalConfig.url && !finalConfig.host) {
            finalConfig.host = 'localhost';
            finalConfig.port = 6333;
            finalConfig.https = false;
        }

        // If URL is not provided, construct it from host and port
        if (!finalConfig.url && finalConfig.host) {
            const protocol = finalConfig.https ? 'https' : 'http';
            const port = finalConfig.port || (finalConfig.https ? 6444 : 6333);
            finalConfig.url = `${protocol}://${finalConfig.host}:${port}`;
        }

        return finalConfig;
    }

    /**
     * Ensure initialization is complete before method execution
     */
    protected async ensureInitialized(): Promise<void> {
        await this.initializationPromise;
        if (!this.client) {
            throw new Error('QdrantClient not initialized');
        }
    }

    async createCollection(collectionName: string, dimension: number, description?: string): Promise<void> {
        await this.ensureInitialized();

        if (!this.client) {
            throw new Error('QdrantClient not initialized');
        }

        console.log(`[QdrantDB] 🔧 Creating collection '${collectionName}' with dimension ${dimension}`);

        // Check if collection already exists
        try {
            const exists = await this.client.collectionExists(collectionName);
            if (exists) {
                console.log(`[QdrantDB] ℹ️  Collection '${collectionName}' already exists`);
                return;
            }
        } catch (error) {
            // Collection doesn't exist, continue with creation
        }

        try {
            await this.client.createCollection(collectionName, {
                vectors: {
                    size: dimension,
                    distance: 'Cosine'
                },
                optimizers_config: {
                    default_segment_number: 2
                },
                replication_factor: 1
            });

            console.log(`[QdrantDB] ✅ Collection '${collectionName}' created successfully`);
        } catch (error) {
            console.error(`[QdrantDB] ❌ Failed to create collection '${collectionName}':`, error);
            throw error;
        }
    }

    async createHybridCollection(collectionName: string, dimension: number, description?: string): Promise<void> {
        await this.ensureInitialized();

        if (!this.client) {
            throw new Error('QdrantClient not initialized');
        }

        console.log(`[QdrantDB] 🔧 Creating hybrid collection '${collectionName}' with dimension ${dimension}`);

        // Check if collection already exists
        try {
            const exists = await this.client.collectionExists(collectionName);
            if (exists) {
                console.log(`[QdrantDB] ℹ️  Collection '${collectionName}' already exists`);
                return;
            }
        } catch (error) {
            // Collection doesn't exist, continue with creation
        }

        try {
            await this.client.createCollection(collectionName, {
                vectors: {
                    size: dimension,
                    distance: 'Cosine'
                },
                sparse_vectors: {
                    content_sparse: {
                        index: {
                            type: 'sparse'
                        }
                    }
                },
                optimizers_config: {
                    default_segment_number: 2
                },
                replication_factor: 1
            });

            console.log(`[QdrantDB] ✅ Hybrid collection '${collectionName}' created successfully`);
        } catch (error) {
            console.error(`[QdrantDB] ❌ Failed to create hybrid collection '${collectionName}':`, error);
            throw error;
        }
    }

    async dropCollection(collectionName: string): Promise<void> {
        await this.ensureInitialized();

        if (!this.client) {
            throw new Error('QdrantClient not initialized');
        }

        console.log(`[QdrantDB] 🗑️  Dropping collection '${collectionName}'`);

        try {
            await this.client.deleteCollection(collectionName);
            console.log(`[QdrantDB] ✅ Collection '${collectionName}' dropped successfully`);
        } catch (error) {
            console.error(`[QdrantDB] ❌ Failed to drop collection '${collectionName}':`, error);
            throw error;
        }
    }

    async hasCollection(collectionName: string): Promise<boolean> {
        await this.ensureInitialized();

        if (!this.client) {
            throw new Error('QdrantClient not initialized');
        }

        try {
            const response = await this.client.collectionExists(collectionName);
            return response.exists || false;
        } catch (error) {
            console.error(`[QdrantDB] ❌ Failed to check collection existence for '${collectionName}':`, error);
            return false;
        }
    }

    async listCollections(): Promise<string[]> {
        await this.ensureInitialized();

        if (!this.client) {
            throw new Error('QdrantClient not initialized');
        }

        try {
            const response = await this.client.getCollections();
            return response.collections?.map((col: any) => col.name) || [];
        } catch (error) {
            console.error(`[QdrantDB] ❌ Failed to list collections:`, error);
            return [];
        }
    }

    async insert(collectionName: string, documents: VectorDocument[]): Promise<void> {
        await this.ensureInitialized();

        if (!this.client) {
            throw new Error('QdrantClient not initialized');
        }

        console.log(`[QdrantDB] 📝 Inserting ${documents.length} documents into collection '${collectionName}'`);

        try {
            const points = documents.map((doc, index) => ({
                id: doc.id,
                vector: doc.vector,
                payload: {
                    content: doc.content,
                    relativePath: doc.relativePath,
                    startLine: doc.startLine,
                    endLine: doc.endLine,
                    fileExtension: doc.fileExtension,
                    metadata: doc.metadata
                }
            }));

            // Insert in batches to avoid payload size limits
            const batchSize = 100;
            for (let i = 0; i < points.length; i += batchSize) {
                const batch = points.slice(i, i + batchSize);
                await this.client.upsert(collectionName, {
                    wait: true,
                    points: batch
                });
            }

            console.log(`[QdrantDB] ✅ Successfully inserted ${documents.length} documents`);
        } catch (error) {
            console.error(`[QdrantDB] ❌ Failed to insert documents into collection '${collectionName}':`, error);
            throw error;
        }
    }

    async insertHybrid(collectionName: string, documents: VectorDocument[]): Promise<void> {
        await this.ensureInitialized();

        if (!this.client) {
            throw new Error('QdrantClient not initialized');
        }

        console.log(`[QdrantDB] 📝 Inserting ${documents.length} hybrid documents into collection '${collectionName}'`);

        try {
            const points = documents.map((doc, index) => ({
                id: doc.id,
                vector: doc.vector,
                sparse_vector: {
                    name: 'content_sparse',
                    values: this.generateSparseVector(doc.content)
                },
                payload: {
                    content: doc.content,
                    relativePath: doc.relativePath,
                    startLine: doc.startLine,
                    endLine: doc.endLine,
                    fileExtension: doc.fileExtension,
                    metadata: doc.metadata
                }
            }));

            // Insert in batches to avoid payload size limits
            const batchSize = 100;
            for (let i = 0; i < points.length; i += batchSize) {
                const batch = points.slice(i, i + batchSize);
                await this.client.upsert(collectionName, {
                    wait: true,
                    points: batch
                });
            }

            console.log(`[QdrantDB] ✅ Successfully inserted ${documents.length} hybrid documents`);
        } catch (error) {
            console.error(`[QdrantDB] ❌ Failed to insert hybrid documents into collection '${collectionName}':`, error);
            throw error;
        }
    }

    async search(collectionName: string, queryVector: number[], options?: SearchOptions): Promise<VectorSearchResult[]> {
        await this.ensureInitialized();

        if (!this.client) {
            throw new Error('QdrantClient not initialized');
        }

        const topK = options?.topK || 10;
        console.log(`[QdrantDB] 🔍 Searching in collection '${collectionName}' with topK=${topK}`);

        try {
            const searchParams: any = {
                vector: queryVector,
                limit: topK,
                score_threshold: options?.threshold || 0.0,
                with_payload: true,
                with_vector: false
            };

            // Add filter if provided
            if (options?.filterExpr && options.filterExpr.trim().length > 0) {
                searchParams.filter = this.parseFilterExpression(options.filterExpr);
            }

            const results = await this.client.search(collectionName, searchParams);

            console.log(`[QdrantDB] ✅ Found ${results.length} search results`);

            return results.map((result: any) => ({
                document: {
                    id: result.id,
                    vector: queryVector, // We don't need the actual vector in results
                    content: result.payload.content,
                    relativePath: result.payload.relativePath,
                    startLine: result.payload.startLine,
                    endLine: result.payload.endLine,
                    fileExtension: result.payload.fileExtension,
                    metadata: result.payload.metadata || {}
                },
                score: result.score
            }));

        } catch (error) {
            console.error(`[QdrantDB] ❌ Failed to search in collection '${collectionName}':`, error);
            throw error;
        }
    }

    async hybridSearch(collectionName: string, searchRequests: HybridSearchRequest[], options?: HybridSearchOptions): Promise<HybridSearchResult[]> {
        await this.ensureInitialized();

        if (!this.client) {
            throw new Error('QdrantClient not initialized');
        }

        console.log(`[QdrantDB] 🔍 Executing hybrid search in collection '${collectionName}'`);

        try {
            // For Qdrant, we'll use dense search + text filtering as a hybrid approach
            // since Qdrant doesn't have built-in BM25 like Milvus
            const denseSearchRequest = searchRequests.find(req => req.anns_field === 'vector');
            if (!denseSearchRequest) {
                throw new Error('No dense vector search request found');
            }

            const limit = options?.limit || denseSearchRequest.limit || 10;
            
            // Perform dense vector search
            const searchParams: any = {
                vector: denseSearchRequest.data as number[],
                limit: limit,
                score_threshold: 0.0,
                with_payload: true,
                with_vector: false
            };

            // Add filter if provided
            if (options?.filterExpr && options.filterExpr.trim().length > 0) {
                searchParams.filter = this.parseFilterExpression(options.filterExpr);
            }

            // Add text-based filtering if we have a sparse search request
            const sparseSearchRequest = searchRequests.find(req => req.anns_field === 'sparse_vector');
            if (sparseSearchRequest && typeof sparseSearchRequest.data === 'string') {
                const queryText = sparseSearchRequest.data;
                const textFilter = {
                    must: [
                        {
                            text_match: {
                                key: 'content',
                                query: queryText
                            }
                        }
                    ]
                };

                // Combine with existing filter if present
                if (searchParams.filter) {
                    searchParams.filter = {
                        must: [searchParams.filter, textFilter]
                    };
                } else {
                    searchParams.filter = textFilter;
                }
            }

            const results = await this.client.search(collectionName, searchParams);

            console.log(`[QdrantDB] ✅ Found ${results.length} hybrid search results`);

            return results.map((result: any) => ({
                document: {
                    id: result.id,
                    content: result.payload.content,
                    vector: [],
                    sparse_vector: [],
                    relativePath: result.payload.relativePath,
                    startLine: result.payload.startLine,
                    endLine: result.payload.endLine,
                    fileExtension: result.payload.fileExtension,
                    metadata: result.payload.metadata || {}
                },
                score: result.score
            }));

        } catch (error) {
            console.error(`[QdrantDB] ❌ Failed to perform hybrid search in collection '${collectionName}':`, error);
            throw error;
        }
    }

    async delete(collectionName: string, ids: string[]): Promise<void> {
        await this.ensureInitialized();

        if (!this.client) {
            throw new Error('QdrantClient not initialized');
        }

        console.log(`[QdrantDB] 🗑️  Deleting ${ids.length} documents from collection '${collectionName}'`);

        try {
            await this.client.delete(collectionName, {
                wait: true,
                points: ids
            });

            console.log(`[QdrantDB] ✅ Successfully deleted ${ids.length} documents`);
        } catch (error) {
            console.error(`[QdrantDB] ❌ Failed to delete documents from collection '${collectionName}':`, error);
            throw error;
        }
    }

    async query(collectionName: string, filter: string, outputFields: string[], limit?: number): Promise<Record<string, any>[]> {
        await this.ensureInitialized();

        if (!this.client) {
            throw new Error('QdrantClient not initialized');
        }

        console.log(`[QdrantDB] 🔍 Querying collection '${collectionName}' with filter: ${filter}`);

        try {
            const filterObj = filter && filter.trim().length > 0 ? this.parseFilterExpression(filter) : undefined;
            
            const scrollParams: any = {
                filter: filterObj,
                limit: limit || 1000,
                with_payload: outputFields.length > 0,
                with_vector: false
            };

            const results = await this.client.scroll(collectionName, scrollParams);
            
            const documents = results.points.map((point: any) => {
                const doc: any = { id: point.id };
                outputFields.forEach(field => {
                    if (field === 'id') return;
                    doc[field] = point.payload[field];
                });
                return doc;
            });

            console.log(`[QdrantDB] ✅ Found ${documents.length} matching documents`);
            return documents;

        } catch (error) {
            console.error(`[QdrantDB] ❌ Failed to query collection '${collectionName}':`, error);
            throw error;
        }
    }

    async checkCollectionLimit(): Promise<boolean> {
        // Qdrant doesn't have collection limits like Zilliz Cloud
        // Always return true to indicate we can create collections
        return true;
    }

    /**
     * Parse filter expression from Milvus format to Qdrant format
     */
    private parseFilterExpression(filterExpr: string): any {
        if (!filterExpr || filterExpr.trim() === '') {
            return undefined;
        }

        // Simple parsing for common patterns
        // This is a basic implementation - you might want to enhance it for complex expressions
        try {
            // Handle relativePath == "path" expressions
            if (filterExpr.includes('relativePath ==')) {
                const match = filterExpr.match(/relativePath == "([^"]+)"/);
                if (match) {
                    return {
                        field: {
                            key: 'relativePath',
                            match: { value: match[1] }
                        }
                    };
                }
            }

            // Handle fileExtension in [...] expressions
            if (filterExpr.includes('fileExtension in')) {
                const match = filterExpr.match(/fileExtension in \[([^\]]+)\]/);
                if (match) {
                    const extensions = match[1].split(',').map((ext: string) => ext.trim().replace(/"/g, ''));
                    return {
                        field: {
                            key: 'fileExtension',
                            match: { any: extensions }
                        }
                    };
                }
            }

            // Return undefined if we can't parse the expression
            return undefined;
        } catch (error) {
            console.warn(`[QdrantDB] ⚠️  Failed to parse filter expression: ${filterExpr}`, error);
            return undefined;
        }
    }

    /**
     * Generate simple sparse vector for text content
     * This is a basic implementation - you might want to use a proper BM25 or TF-IDF implementation
     */
    private generateSparseVector(content: string): { indices: number[], values: number[] } {
        // Simple term frequency based sparse vector
        const terms = content.toLowerCase().split(/\W+/).filter(term => term.length > 2);
        const termFreq = new Map<string, number>();
        
        terms.forEach(term => {
            termFreq.set(term, (termFreq.get(term) || 0) + 1);
        });

        const indices: number[] = [];
        const values: number[] = [];

        // Convert terms to hash indices and normalized frequencies
        termFreq.forEach((freq, term) => {
            const index = this.hashTerm(term);
            indices.push(index);
            values.push(freq / terms.length); // Normalized frequency
        });

        return { indices, values };
    }

    /**
     * Simple hash function for terms
     */
    private hashTerm(term: string): number {
        let hash = 0;
        for (let i = 0; i < term.length; i++) {
            const char = term.charCodeAt(i);
            hash = ((hash << 5) - hash) + char;
            hash = hash & hash; // Convert to 32-bit integer
        }
        return Math.abs(hash);
    }
}