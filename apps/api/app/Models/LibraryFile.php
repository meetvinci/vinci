<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Support\Facades\Storage;
use Illuminate\Filesystem\FilesystemAdapter;

class LibraryFile extends Model
{
    use HasUuids;

    protected $table = 'files';
    public $timestamps = false;
    protected $guarded = [];
    protected $hidden = ['owner'];
    protected function casts(): array
    {
        return ['tags' => 'array'];
    }

    public function objectKey(): string
    {
        return $this->owner.'/'.$this->id;
    }

    public static function disk(): FilesystemAdapter
    {
        return Storage::build(config('files.disk'));
    }
}
