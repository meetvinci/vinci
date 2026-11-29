<?php

return [
    'disk' => [
        'driver' => 's3',
        'region' => 'us-east-1',
        'bucket' => 'files',
        'endpoint' => env('FILES_S3_ENDPOINT', 'http://objects:8333'),
        'use_path_style_endpoint' => true,
        'key' => 'vinci-files',
        'secret' => env('FILES_S3_SECRET'),
        'throw' => true,
    ],
    'indexer' => env('FILES_INDEXER_URL', 'http://indexer:8001'),
    'qdrant' => env('FILES_QDRANT_URL', 'http://qdrant:6333'),
];
