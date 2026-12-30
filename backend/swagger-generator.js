const fs = require('fs');
const swaggerAutogen = require('swagger-autogen')();

const doc = {
    info: {
        title: 'E-Community API',
        description: 'API documentation for E-Community',
        version: '1.0.0'
    },
    host: process.env.SWAGGER_HOST || 'localhost:5000',
    schemes: ['http'],
    tags: [
        { name: 'Users', description: 'User profile, auth, and follow APIs' },
        { name: 'Messages', description: 'Direct message APIs' },
        { name: 'Conversations', description: 'Unified inbox & group chat APIs' },
        { name: 'Posts', description: 'Post feed and interaction APIs' },
        { name: 'Stories', description: '24h Stories APIs' },
        { name: 'Comments', description: 'Comment APIs' },
        { name: 'Search', description: 'Search APIs' },
        { name: 'WebRTC', description: 'Call and RTC helper APIs' },
        { name: 'Uploads', description: 'Upload and media APIs' },
        { name: 'Notifications', description: 'Realtime notification APIs' },
        { name: 'Reports', description: 'Content & user safety report APIs' },
        { name: 'Admin', description: 'Admin RBAC moderation APIs' },
    ],
    components: {
        securitySchemes: {
            bearerAuth: {
                type: 'http',
                scheme: 'bearer',
                bearerFormat: 'JWT'
            }
        }
    }
};

const outputFile = './swagger-output.json';
const endpointsFiles = [
    './app.js',
    './routes/userRoutes.js',
    './routes/messageRoutes.js',
    './routes/conversationRoutes.js',
    './routes/postRoutes.js',
    './routes/storyRoutes.js',
    './routes/commentRoutes.js',
    './routes/searchRoutes.js',
    './routes/webrtcRoutes.js',
    './routes/uploadRoutes.js',
    './routes/notificationRoutes.js',
    './routes/reportRoutes.js',
    './routes/adminRoutes.js',
];

const routeTagRules = [
    { prefix: '/api/users', tag: 'Users' },
    { prefix: '/api/messages', tag: 'Messages' },
    { prefix: '/api/conversations', tag: 'Conversations' },
    { prefix: '/api/posts', tag: 'Posts' },
    { prefix: '/api/stories', tag: 'Stories' },
    { prefix: '/api/comments', tag: 'Comments' },
    { prefix: '/api/search', tag: 'Search' },
    { prefix: '/api/webrtc', tag: 'WebRTC' },
    { prefix: '/api/uploads', tag: 'Uploads' },
    { prefix: '/api/notifications', tag: 'Notifications' },
    { prefix: '/api/reports', tag: 'Reports' },
    { prefix: '/api/admin', tag: 'Admin' },
];

const resolveTag = (routePath) => {
    const rule = routeTagRules.find(({ prefix }) => routePath.startsWith(prefix));
    return rule ? rule.tag : 'Misc';
};

const postProcessSwaggerFile = () => {
    const raw = fs.readFileSync(outputFile, 'utf8');
    const spec = JSON.parse(raw);

    const filteredPaths = Object.entries(spec.paths || {}).filter(([routePath]) => routePath.startsWith('/api/'));

    spec.paths = filteredPaths.reduce((accumulator, [routePath, operations]) => {
        const tag = resolveTag(routePath);
        const taggedOperations = Object.fromEntries(
            Object.entries(operations).map(([method, operation]) => [
                method,
                {
                    ...operation,
                    tags: operation.tags && operation.tags.length > 0 ? operation.tags : [tag],
                },
            ])
        );

        accumulator[routePath] = taggedOperations;
        return accumulator;
    }, {});

    fs.writeFileSync(outputFile, JSON.stringify(spec, null, 2));
};

swaggerAutogen(outputFile, endpointsFiles, doc)
    .then(() => {
        postProcessSwaggerFile();
        console.log('Swagger file generated and grouped by model tags at swagger-output.json');
    })
    .catch((error) => {
        console.error('Swagger generation failed:', error);
        process.exitCode = 1;
    });