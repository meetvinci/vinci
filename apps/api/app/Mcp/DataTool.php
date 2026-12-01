<?php

namespace App\Mcp;

use App\Files;
use App\FileSearch;
use App\Models\LibraryFile;
use Closure;
use Illuminate\Database\RecordsNotFoundException;
use Illuminate\Http\Exceptions\HttpResponseException;
use Illuminate\Http\Request;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;
use Laravel\Mcp\Response;
use Laravel\Mcp\ResponseFactory;
use Laravel\Mcp\Server\Tool;
use Symfony\Component\HttpFoundation\Response as HttpResponse;
use Symfony\Component\HttpKernel\Exception\HttpExceptionInterface;

class DataTool extends Tool
{
    private const READ_ONLY = ['list_files', 'get_file', 'search_files'];

    public function __construct(private array $operation)
    {
        $this->name = $operation[0];
        $this->title = Str::headline($this->name);
        $this->description = $operation[5];
    }

    public function toArray(): array
    {
        $properties = [];
        $required = [];
        foreach (array_filter(explode(' ', trim($this->operation[3].' '.$this->operation[4]))) as $spec) {
            $key = rtrim($spec, '!');
            // The host names where a file came from, never the model.
            if ($key === 'source') {
                continue;
            }
            $properties[$key] = $this->argument($key);
            if (str_ends_with($spec, '!') || in_array($key, explode(' ', $this->operation[3]), true)) {
                $required[] = $key;
            }
        }
        $read = in_array($this->name, self::READ_ONLY, true);
        $tool = parent::toArray();
        $tool['inputSchema'] = ['type' => 'object', 'properties' => (object) $properties, 'additionalProperties' => false];
        if ($required) {
            $tool['inputSchema']['required'] = $required;
        }
        $file = ['type' => 'object', 'required' => ['id', 'name', 'kind', 'tags', 'status', 'download_url']];
        $result = match ($this->name) {
            'upload_file' => ['type' => 'object', 'required' => ['upload_url', 'upload_token']],
            'retry_file_index', 'set_file_tags', 'rename_file' => $file,
            'get_file' => ['required' => [...$file['required'], 'similar']] + $file,
            'list_files' => ['type' => 'object', 'required' => ['data', 'next_page'], 'properties' => ['data' => ['type' => 'array', 'items' => $file], 'next_page' => ['type' => ['integer', 'null']]]],
            'trash_files', 'restore_files' => ['type' => 'object', 'required' => ['data'], 'properties' => ['data' => ['type' => 'array', 'items' => $file]]],
            'search_files' => ['type' => 'object', 'required' => ['results', 'searched', 'reading', 'unreadable', 'total'], 'properties' => ['results' => ['type' => 'array', 'items' => ['type' => 'object',
                'required' => ['file_id', 'name', 'passage_id', 'closeness', 'text', 'page', 'download_url'], 'properties' => ['file_id' => ['type' => 'string'], 'passage_id' => ['type' => ['string', 'null']],
                    'closeness' => ['enum' => ['words', ...array_keys(FileSearch::CLOSENESS), null]], 'text' => ['type' => ['string', 'null']], 'page' => ['type' => ['integer', 'null']]]]]]],
        };
        $tool['outputSchema'] = ['type' => 'object', 'required' => ['result'], 'properties' => ['result' => $result]];
        $tool['annotations'] = ['readOnlyHint' => $read, 'openWorldHint' => false];
        if (! $read) {
            $tool['annotations']['destructiveHint'] = ! in_array($this->name, ['upload_file', 'restore_files'], true);
        }

        return $tool;
    }

    private function argument(string $key): array
    {
        $string = ['type' => 'string'];

        return match ($key) {
            'filename' => $string,
            'tag' => $string + ['description' => 'Only files with this tag.'],
            'query' => $string + ['minLength' => 1, 'maxLength' => 1000, 'description' => 'Words or a question. "Quoted words" must stand there exactly.'],
            'file_id' => $string + ['format' => 'uuid', 'description' => 'File ID from list_files, search_files or an upload.'],
            'file_ids' => ['type' => 'array', 'items' => $string + ['format' => 'uuid'], 'minItems' => 1, 'maxItems' => 200, 'uniqueItems' => true],
            'added_after', 'added_before' => $string + ['format' => 'date-time', 'description' => 'When the file was saved. Lower bound inclusive, upper bound exclusive.'],
            'limit' => ['type' => 'integer', 'minimum' => 1, 'maximum' => 40, 'default' => 40, 'description' => 'Most passages to return.'],
            'size' => ['type' => 'integer', 'minimum' => 1, 'maximum' => Files::MAX_BYTES],
            'tags' => ['type' => 'array', 'items' => $string, 'maxItems' => 20],
            'kind' => $string + ['enum' => LibraryFile::KINDS, 'description' => 'Only files of this kind.'],
            'page' => ['type' => 'integer', 'minimum' => 1, 'default' => 1, 'description' => 'Use next_page from the previous result. Each page holds up to 50.'],
            'name' => $string + ['minLength' => 1, 'maxLength' => 255, 'description' => 'New file name with its extension.'],
        };
    }

    public function handle()
    {
        return self::answer(fn (object $arguments) => $this->run($arguments));
    }

    // Runs a tool on its arguments as sent (objects stay objects) and answers with the result as JSON text and as
    // structured content. A refusal is a tool error whose text is JSON: the status, the message and, for a value, the
    // path it was found at (`errors`) or the fields to change first (`fields`), so the model can correct its call.
    public static function answer(Closure $run): Response|ResponseFactory
    {
        $arguments = json_decode(request()->getContent())->params->arguments ?? (object) [];
        if (! is_object($arguments)) {
            return Response::error('Send tool arguments as a JSON object.');
        }
        try {
            $result = $run($arguments);
            $text = $result === null ? Response::text('Done.') : Response::json($result);

            return Response::make($text)->withStructuredContent(['result' => $result]);
        } catch (ValidationException $error) {
            return self::refusal(422, ['message' => $error->getMessage(), 'errors' => $error->errors()]);
        } catch (HttpResponseException $error) {
            $response = $error->getResponse();

            return self::refusal($response->getStatusCode(), json_decode($response->getContent(), true) ?? ['message' => 'Request failed.']);
        } catch (RecordsNotFoundException) {
            return self::refusal(404, ['message' => 'Requested item not found.']);
        } catch (HttpExceptionInterface $error) {
            return self::refusal($error->getStatusCode(), ['message' => $error->getMessage() ?: 'Request failed.']);
        }
    }

    // A request as the acting user's HTTP request would carry it: query parameters, and a JSON body when there is one.
    public static function request(array $query = [], mixed $body = null): Request
    {
        $request = Request::create('/?'.http_build_query($query), $body === null ? 'GET' : 'POST', server: ['CONTENT_TYPE' => 'application/json'],
            content: $body === null ? null : json_encode($body, JSON_THROW_ON_ERROR));
        $request->setUserResolver(request()->getUserResolver());

        return $request;
    }

    private static function refusal(int $status, array $body): Response
    {
        return Response::error(json_encode(['status' => $status, ...$body], JSON_THROW_ON_ERROR | JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE));
    }

    // Calls the operation's controller method as its HTTP route would, with the path argument and a JSON body.
    private function run(object $input): mixed
    {
        [, $controller, $method, $path, $body] = $this->operation;
        $arguments = clone $input;
        $parameters = [];
        if ($path !== '') {
            abort_unless(Str::isUuid($arguments->$path ?? null), 422, "Invalid $path.");
            $parameters[] = $arguments->$path;
            unset($arguments->$path);
        }
        $allowed = [];
        foreach (array_filter(explode(' ', $body)) as $spec) {
            $key = rtrim($spec, '!');
            abort_if(str_ends_with($spec, '!') && ! isset($arguments->$key), 422, "Supply $key.");
            $allowed[] = $key;
        }
        $unknown = array_diff(array_keys((array) $arguments), $allowed);
        abort_if($unknown, 422, 'Unknown arguments: '.implode(', ', $unknown));
        if ($body !== '') {
            array_unshift($parameters, self::request(body: $arguments));
        }
        $result = app($controller)->callAction($method, $parameters);
        if ($result instanceof HttpResponse) {
            $result = $result->getStatusCode() === 204 ? null : json_decode($result->getContent(), flags: JSON_THROW_ON_ERROR);
        }

        return $result;
    }
}
