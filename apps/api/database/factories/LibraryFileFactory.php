<?php

namespace Database\Factories;

use App\Models\LibraryFile;
use App\Models\User;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends Factory<LibraryFile>
 */
class LibraryFileFactory extends Factory
{
    public function definition(): array
    {
        return [
            'owner' => fn () => fake()->unique()->regexify('[a-z][a-z0-9]{11}'),
            'name' => fake()->word().'.txt',
            'mime_type' => 'text/plain',
            'kind' => 'text',
            'size' => fake()->numberBetween(1, 10_000),
            'tags' => [],
            'status' => 'ready',
        ];
    }

    // A file of this user's library, which belongs to their daemon by its slug.
    public function ownedBy(User $user): static
    {
        return $this->state(['owner' => $user->daemon->slug]);
    }

    public function trashed(): static
    {
        return $this->state(['trashed_at' => now()]);
    }
}
