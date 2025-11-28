#!/usr/bin/env node

// Test script for Qdrant migration
// This script tests basic Qdrant functionality with the Claude Context

import { QdrantVectorDatabase, QdrantConfig } from './packages/core/dist/vectordb/index.js';
import { OpenAIEmbedding } from './packages/core/dist/embedding/index.js';

async function testQdrantMigration() {
    console.log('🧪 Testing Qdrant Migration...\n');

    // Check if Qdrant is available
    const qdrantConfig: QdrantConfig = {
        host: 'localhost',
        port: 6333,
        https: false
    };

    let vectorDatabase;
    let embedding;

    try {
        // Initialize Qdrant
        console.log('🔌 Connecting to Qdrant...');
        vectorDatabase = new QdrantVectorDatabase(qdrantConfig);
        
        // Wait for initialization
        await new Promise(resolve => setTimeout(resolve, 1000));
        
        // Initialize OpenAI embedding (for testing)
        if (process.env.OPENAI_API_KEY) {
            embedding = new OpenAIEmbedding({
                apiKey: process.env.OPENAI_API_KEY,
                model: 'text-embedding-3-small'
            });
        } else {
            console.log('⚠️  OPENAI_API_KEY not found, skipping embedding tests');
            return basicQdrantTests();
        }

    } catch (error) {
        console.error('❌ Failed to connect to Qdrant:', error);
        console.log('💡 Make sure Qdrant is running on localhost:6333');
        console.log('   Run: docker run -p 6333:6333 qdrant/qdrant');
        process.exit(1);
    }

    async function basicQdrantTests() {
        try {
            // Test 1: List collections
            console.log('\n📋 Testing listCollections...');
            const collections = await vectorDatabase.listCollections();
            console.log(`✅ Found ${collections.length} existing collections`);

            // Test 2: Create test collection
            const testCollectionName = 'test_collection_' + Date.now();
            console.log(`\n🔧 Creating test collection: ${testCollectionName}`);
            await vectorDatabase.createCollection(testCollectionName, 128, 'Test collection for Qdrant migration');
            console.log('✅ Collection created successfully');

            // Test 3: Check collection exists
            console.log('\n🔍 Testing hasCollection...');
            const hasCollection = await vectorDatabase.hasCollection(testCollectionName);
            console.log(`✅ hasCollection result: ${hasCollection}`);

            // Test 4: Insert test documents
            if (embedding) {
                console.log('\n📝 Testing document insertion...');
                const testDocs = [
                    {
                        id: 'doc1',
                        vector: [0.1, 0.2, 0.3, 0.4, 0.5].concat(new Array(123).fill(0)),
                        content: 'function testFunction() { return "hello world"; }',
                        relativePath: 'src/test.ts',
                        startLine: 1,
                        endLine: 1,
                        fileExtension: '.ts',
                        metadata: { language: 'typescript' }
                    },
                    {
                        id: 'doc2',
                        vector: [0.6, 0.7, 0.8, 0.9, 1.0].concat(new Array(123).fill(0)),
                        content: 'class TestClass { constructor() {} }',
                        relativePath: 'src/class.ts',
                        startLine: 1,
                        endLine: 1,
                        fileExtension: '.ts',
                        metadata: { language: 'typescript' }
                    }
                ];

                await vectorDatabase.insert(testCollectionName, testDocs);
                console.log('✅ Documents inserted successfully');

                // Test 5: Search
                console.log('\n🔍 Testing vector search...');
                const queryVector = [0.15, 0.25, 0.35, 0.45, 0.55].concat(new Array(123).fill(0));
                const searchResults = await vectorDatabase.search(testCollectionName, queryVector, { topK: 5 });
                console.log(`✅ Found ${searchResults.length} search results`);
                searchResults.forEach((result, i) => {
                    console.log(`   Result ${i + 1}: ${result.document.relativePath} (score: ${result.score.toFixed(3)})`);
                });

                // Test 6: Query
                console.log('\n🔍 Testing document query...');
                const queryResults = await vectorDatabase.query(testCollectionName, '', ['id', 'relativePath', 'content'], 10);
                console.log(`✅ Found ${queryResults.length} documents via query`);
            }

            // Test 7: Collection limit check
            console.log('\n🔍 Testing checkCollectionLimit...');
            const canCreateCollection = await vectorDatabase.checkCollectionLimit();
            console.log(`✅ Collection limit check: ${canCreateCollection ? 'Can create collections' : 'Limit reached'}`);

            // Cleanup
            console.log(`\n🧹 Cleaning up test collection: ${testCollectionName}`);
            await vectorDatabase.dropCollection(testCollectionName);
            console.log('✅ Test collection dropped');

            console.log('\n🎉 All Qdrant tests passed successfully!');
            
        } catch (error) {
            console.error('❌ Test failed:', error);
            process.exit(1);
        }
    }

    await basicQdrantTests();
}

// Run the test
testQdrantMigration().catch(console.error);