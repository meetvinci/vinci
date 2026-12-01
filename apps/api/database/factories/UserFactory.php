<?php

namespace Database\Factories;

use App\Models\Daemon;
use App\Models\User;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends Factory<User>
 */
class UserFactory extends Factory
{
    // Every account's password unless a test gives another.
    public const PASSWORD = 'password-for-tests';

    public function definition(): array
    {
        return [
            // Lowercase, as the API stores every email.
            'email' => fake()->unique()->safeEmail(),
            'name' => fake()->name(),
            'password' => self::PASSWORD,
        ];
    }

    // Holds the admin role, which the `admin` Gate asks for.
    public function admin(): static
    {
        return $this->afterCreating(fn (User $user) => $user->roles()->create(['role' => 'admin']));
    }

    // A user: an account with an active personal space (its daemon, enabled and not removed).
    public function withSpace(array $daemon = []): static
    {
        return $this->has(Daemon::factory()->state($daemon), 'daemon');
    }

    public function disabled(): static
    {
        return $this->state(['disabled_at' => now()]);
    }
}
