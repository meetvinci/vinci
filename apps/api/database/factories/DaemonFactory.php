<?php

namespace Database\Factories;

use App\Models\Daemon;
use App\Models\User;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends Factory<Daemon>
 */
class DaemonFactory extends Factory
{
    public function definition(): array
    {
        return [
            'slug' => fake()->unique()->regexify('[a-z][a-z0-9]{11}'),
            'user_id' => User::factory(),
            'name' => fake()->firstName(),
            'is_enabled' => true,
            'is_advanced' => false,
        ];
    }

    public function disabled(): static
    {
        return $this->state(['is_enabled' => false]);
    }

    // As a removal leaves the row: without its person, turned off, its tokens ended.
    public function removed(): static
    {
        return $this->state(['user_id' => null, 'is_enabled' => false, 'removed_at' => now(), 'token_version' => 2]);
    }
}
