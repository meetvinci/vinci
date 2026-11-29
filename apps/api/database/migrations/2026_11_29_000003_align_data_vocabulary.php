<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    public function up(): void
    {
        $this->rename(true);
    }

    public function down(): void
    {
        $this->rename(false);
    }

    private function rename(bool $forward): void
    {
        // Serialize the cutover with requests from either application version.
        DB::statement("SELECT pg_advisory_xact_lock(hashtext('vinci:entity-model'))");
        DB::statement("SELECT pg_advisory_xact_lock(hashtext('vinci:data-model'))");

        $schema = $forward ? 'entity' : 'data';
        $tables = DB::select('SELECT table_name FROM information_schema.tables WHERE table_schema = ? AND table_type = ?', [$schema, 'BASE TABLE']);
        foreach ($tables as $table) {
            $qualified = DB::connection()->getQueryGrammar()->wrapTable($schema.'.'.$table->table_name);
            $columns = DB::table('information_schema.columns')->where('table_schema', $schema)
                ->where('table_name', $table->table_name)->pluck('column_name')->all();
            // Move user fields out of the way before renaming Vinci's two system columns.
            $moves = ['entry_id' => '_entry_id', 'table_key' => '_table_key', 'entity_id' => 'entry_id',
                'entity_type' => 'table_key', '_entity_id' => 'entity_id', '_entity_type' => 'entity_type'];
            foreach ($forward ? $moves : array_flip(array_reverse($moves, true)) as $from => $to) {
                if (in_array($from, $columns, true)) {
                    DB::statement("ALTER TABLE $qualified RENAME COLUMN \"$from\" TO \"$to\"");
                }
            }
        }

        // migrate:fresh removes tables but can leave an empty namespace. RESTRICT protects existing objects.
        DB::statement($forward ? 'DROP SCHEMA IF EXISTS data RESTRICT' : 'DROP SCHEMA IF EXISTS entity RESTRICT');
        $renames = [
            'SCHEMA' => ['entity' => 'data'],
            'TABLE' => ['entity_types' => 'tables', 'entity_fields' => 'fields', 'entities' => 'entries'],
            'SEQUENCE' => ['entities_id_seq' => 'entries_id_seq'],
            'INDEX' => ['entities_type_index' => 'entries_table_key_index'],
        ];
        $columns = [
            'tables' => ['key' => 'table_key'],
            'fields' => ['type' => 'table_key', 'key' => 'field_key'],
            'entries' => ['type' => 'table_key', 'properties' => 'values'],
            'relations' => ['from_entity_id' => 'from_entry_id', 'to_entity_id' => 'to_entry_id', 'properties' => 'values'],
        ];
        $constraints = [
            'tables' => ['entity_types_pkey' => 'tables_pkey'],
            'fields' => ['entity_fields_pkey' => 'fields_pkey', 'entity_fields_type_foreign' => 'fields_table_key_foreign'],
            'entries' => ['entities_pkey' => 'entries_pkey', 'entities_id_type_unique' => 'entries_id_table_key_unique', 'entities_type_foreign' => 'entries_table_key_foreign'],
            'relations' => ['relations_from_entity_id_foreign' => 'relations_from_entry_id_foreign', 'relations_to_entity_id_foreign' => 'relations_to_entry_id_foreign',
                'relations_from_entity_id_label_to_entity_id_unique' => 'relations_from_entry_id_label_to_entry_id_unique'],
        ];
        foreach ($renames as $kind => $names) {
            foreach ($forward ? $names : array_flip($names) as $from => $to) {
                $prefix = $kind === 'SCHEMA' ? '' : 'public.';
                DB::statement("ALTER $kind $prefix\"$from\" RENAME TO \"$to\"");
            }
        }
        foreach (['COLUMN' => $columns, 'CONSTRAINT' => $constraints] as $kind => $byTable) {
            foreach ($byTable as $table => $names) {
                $table = $forward ? $table : (array_flip($renames['TABLE'])[$table] ?? $table);
                foreach ($forward ? $names : array_flip($names) as $from => $to) {
                    DB::statement("ALTER TABLE public.\"$table\" RENAME $kind \"$from\" TO \"$to\"");
                }
            }
        }
        [$table, $from, $to] = $forward ? ['fields', 'target_type', 'target_table_key'] : ['entity_fields', 'target_table_key', 'target_type'];
        DB::update("UPDATE public.$table SET settings = (settings - ?::text) || jsonb_build_object(?::text, settings -> ?::text)
            WHERE kind = 'relation' AND jsonb_exists(settings, ?)", [$from, $to, $from, $from]);
    }
};
