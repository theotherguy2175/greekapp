.PHONY: docker-build

docker-build:
	docker buildx build --platform linux/amd64 -t git.casteel.pw/ccasteel/koine-search:latest --push .
