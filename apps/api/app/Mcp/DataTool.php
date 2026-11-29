<?php

namespace App\Mcp;

use Illuminate\Contracts\JsonSchema\JsonSchema;
use Illuminate\Database\RecordsNotFoundException;
use Illuminate\Http\Request;
use Illuminate\Pagination\Paginator;
use Illuminate\Validation\ValidationException;
use Laravel\Mcp\Response;
use Laravel\Mcp\Server\Tool;
use Symfony\Component\HttpFoundation\Response as HttpResponse;
use Symfony\Component\HttpKernel\Exception\HttpExceptionInterface;

class DataTool extends Tool
{
    private array $routeKeys;
    private array $bodyKeys;

    public function __construct(string $name, private string $controller, private string $method,
        string $routeKeys, string $bodyKeys, string $description)
    {
        $this->name = $name;
        $this->description = $description;
        $this->routeKeys = $routeKeys === '' ? [] : explode(' ', $routeKeys);
        $this->bodyKeys = $bodyKeys === '' ? [] : explode(' ', $bodyKeys);
    }

    public function schema(JsonSchema $schema): array
    {
        $fields = [];
        foreach ([...$this->routeKeys, ...$this->bodyKeys] as $spec) {
            $key = rtrim($spec, '!');
            $field = match ($key) {
                'entity', 'relation', 'entity_id', 'from_entity_id', 'to_entity_id', 'page' => $schema->integer()->min(1),
                'related', 'properties', 'settings' => $schema->object(),
                'required' => $schema->boolean(),
                'keys' => $schema->array()->items($schema->string()),
                'kind' => $schema->string()->enum(['text', 'number', 'boolean', 'date', 'datetime', 'url', 'select', 'multi_select', 'relation']),
                default => $schema->string(),
            };
            $fields[$key] = str_ends_with($spec, '!') || in_array($key, $this->routeKeys, true) ? $field->required() : $field;
        }
        return $fields;
    }

    public function handle(): Response
    {
        // MCP's associative argument map collapses empty JSON objects into arrays. Preserve the wire representation.
        $arguments = json_decode(request()->getContent())->params->arguments ?? (object) [];
        if (!is_object($arguments)) {
            return Response::error('Send tool arguments as a JSON object.');
        }
        $parameters = [];
        foreach ($this->routeKeys as $key) {
            $value = $arguments->$key ?? null;
            $valid = in_array($key, ['entity', 'relation'], true)
                ? is_int($value) && $value > 0
                : is_string($value) && preg_match('/^[a-z][a-z0-9_]{0,63}$/D', $value);
            if (!$valid) {
                return Response::error("Invalid $key.");
            }
            $parameters[] = (string) $value;
            unset($arguments->$key);
        }
        if ($this->bodyKeys) {
            $body = Request::create('/', 'POST', server: ['CONTENT_TYPE' => 'application/json'],
                content: json_encode($arguments, JSON_THROW_ON_ERROR));
            $body->setUserResolver(request()->getUserResolver());
            array_unshift($parameters, $body);
        }
        try {
            $result = app($this->controller)->callAction($this->method, $parameters);
            if ($result instanceof Paginator) {
                $result = [
                    'data' => $result->items(),
                    'page' => $result->currentPage(),
                    'next_page' => $result->hasMorePages() ? $result->currentPage() + 1 : null,
                ];
            }
            return Response::text($result instanceof HttpResponse
                ? ($result->getContent() ?: 'Done.')
                : json_encode($result, JSON_THROW_ON_ERROR));
        } catch (ValidationException $error) {
            return Response::error(json_encode($error->errors(), JSON_THROW_ON_ERROR));
        } catch (RecordsNotFoundException) {
            return Response::error('Record not found.');
        } catch (HttpExceptionInterface $error) {
            return Response::error($error->getMessage() ?: "Request failed ({$error->getStatusCode()}).");
        }
    }
}
