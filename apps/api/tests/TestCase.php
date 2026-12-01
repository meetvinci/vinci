<?php

namespace Tests;

use Illuminate\Foundation\Testing\TestCase as BaseTestCase;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\DB;
use RuntimeException;

abstract class TestCase extends BaseTestCase
{
    // The suite wipes its database: it refuses to start on any other than the test one, before a migration runs.
    public const DATABASE = 'vinci_test';

    public function createApplication()
    {
        $app = parent::createApplication();
        $database = DB::connection()->getDatabaseName();

        if (DB::connection()->getDriverName() !== 'pgsql' || $database !== self::DATABASE) {
            throw new RuntimeException('The tests wipe their database and run only on PostgreSQL\'s '.self::DATABASE.', not on '.$database.'.');
        }

        // Passport signs access tokens and the consent with a key pair, which the first run makes in storage/oauth.
        if (! file_exists(storage_path('oauth/oauth-private.key'))) {
            Artisan::call('passport:keys');
        }

        return $app;
    }

    // The next request starts as a new one from another client would: Laravel keeps the session store, the guards'
    // signed-in users, the default guard and the cookies and headers given before in memory from one test request to the next.
    public function nextRequest(): static
    {
        $this->defaultHeaders = [];
        $this->defaultCookies = [];
        $this->unencryptedCookies = [];
        $this->app['session']->forgetDrivers();
        $this->app->forgetInstance('session.store');
        $this->app['auth']->forgetGuards();
        $this->app->forgetInstance('auth.driver');
        // A route with `auth:api` makes its guard the default one, in the configuration too.
        $this->app['auth']->shouldUse('web');

        return $this;
    }
}
