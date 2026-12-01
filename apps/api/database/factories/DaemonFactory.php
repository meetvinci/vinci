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
}
